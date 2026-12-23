/**
 * Uygulama içi yönetim merkezi arama yardımcıları.
 *
 * Web yönetim panelindeki (admin/src/lib/globalSearch.ts) normalize/eşleştirme
 * kurallarıyla aynı davranışı korur: Türkçe karakter ve büyük/küçük harf
 * duyarsız arama, alan ağırlıklı puanlama.
 */

export type AdminSearchKind = 'page' | 'tab';

export interface AdminSearchSource {
  id: string;
  kind: AdminSearchKind;
  title: string;
  description: string;
  keywords: string;
}

const TR_CHAR_MAP: Record<string, string> = {
  İ: 'i',
  I: 'i',
  ı: 'i',
  Ş: 's',
  ş: 's',
  Ğ: 'g',
  ğ: 'g',
  Ü: 'u',
  ü: 'u',
  Ö: 'o',
  ö: 'o',
  Ç: 'c',
  ç: 'c',
  Â: 'a',
  â: 'a',
  Î: 'i',
  î: 'i',
  Û: 'u',
  û: 'u',
};

function normalizeChar(char: string): string {
  const mapped = TR_CHAR_MAP[char];
  if (mapped) return mapped;
  const lower = char.toLowerCase();
  if (lower >= 'a' && lower <= 'z') return lower;
  if (lower >= '0' && lower <= '9') return lower;
  const base = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (base.length === 1 && base >= 'a' && base <= 'z') return base;
  return ' ';
}

/** Türkçe karakter ve büyük/küçük harf duyarsız arama metni üretir. */
export function normalizeAdminSearchText(value: string): string {
  let out = '';
  for (let index = 0; index < value.length; index += 1) {
    out += normalizeChar(value[index]);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function matchToken(haystack: string, token: string): number {
  if (!haystack || !token) return 0;
  if (haystack === token) return 100;
  const index = haystack.indexOf(token);
  if (index === 0) return 88;
  if (index > 0) {
    return haystack[index - 1] === ' ' ? 74 : 55;
  }
  if (token.length < 3) return 0;
  const initials = haystack
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .join('');
  return initials.startsWith(token) ? 20 : 0;
}

function scoreEntry(entry: AdminSearchSource, normalizedQuery: string, tokens: string[]): number {
  const title = normalizeAdminSearchText(entry.title);
  const fields: { text: string; weight: number }[] = [
    { text: title, weight: 3 },
    { text: normalizeAdminSearchText(entry.keywords), weight: 1.35 },
    { text: normalizeAdminSearchText(entry.description), weight: 1 },
    { text: normalizeAdminSearchText(entry.id), weight: 0.6 },
  ];

  let score = 0;
  for (const token of tokens) {
    let best = 0;
    for (const field of fields) {
      const value = matchToken(field.text, token) * field.weight;
      if (value > best) best = value;
    }
    if (best <= 0) return 0;
    score += best;
  }

  if (title === normalizedQuery) score += 220;
  else if (title.startsWith(normalizedQuery)) score += 90;
  else if (tokens.length === 1 && title.split(' ').some((word) => word.startsWith(tokens[0]))) {
    score += 45;
  }
  if (tokens.length > 1 && title.includes(normalizedQuery)) score += 50;
  if (title.startsWith(tokens[0])) score += 18;
  if (entry.kind === 'page') score += 6;
  return score;
}

/** Sorguyla eşleşen kayıtları puanına göre sıralı döndürür. */
export function rankAdminSearch<T extends AdminSearchSource>(
  items: readonly T[],
  query: string,
): T[] {
  const normalizedQuery = normalizeAdminSearchText(query);
  if (!normalizedQuery) return [];
  const tokens = normalizedQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];

  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    const score = scoreEntry(item, normalizedQuery, tokens);
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.item.kind !== b.item.kind) return a.item.kind === 'page' ? -1 : 1;
    return a.item.title.localeCompare(b.item.title, 'tr');
  });
  return scored.map((entry) => entry.item);
}
