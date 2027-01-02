/**
 * Sohbet mesajı metnindeki bağlantıları bulan ve güvenli biçime çeviren katman.
 *
 * Balon metni düz `Text` olarak çizildiğinde adresler okunuyor ama dokunulamıyordu.
 * Buradaki ayrıştırma, metni "düz metin / bağlantı" parçalarına böler; bağlantı
 * parçası `LinkedText` içinde tıklanabilir çizilir ve `openMessageLink` ile
 * UYGULAMA İÇİNDE açılır (harici tarayıcı sekmesine hiç düşmez).
 *
 * Yanlış pozitifleri bastırmak için çıplak alan adları yalnızca `KNOWN_TLDS`
 * listesindeki uzantılarla eşleşir; `v1.2`, `file.txt`, `3.14` gibi metinler
 * bağlantı sayılmaz. `example.com` gibi tek etiketli alan adları da tanınır.
 */

export type MessageLinkKind = 'web' | 'email';

export interface MessageLink {
  /** Mesajda görünen ham parça (balonda bu metin çizilir). */
  raw: string;
  /** Açılacak tam adres: web için şemalı URL, e-posta için `mailto:`. */
  href: string;
  kind: MessageLinkKind;
  /** Kartta gösterilen kısa alan adı (ör. `ntv.com.tr`). */
  host: string;
}

export interface MessageTextSegment {
  text: string;
  link: MessageLink | null;
}

/**
 * Çıplak alan adlarında kabul edilen üst düzey uzantılar. Liste dışı bir son
 * etiket ("resim.jpg", "sürüm.v2") bağlantıya dönüştürülmez.
 */
const KNOWN_TLDS = new Set([
  // genel
  'com', 'org', 'net', 'edu', 'gov', 'mil', 'int', 'info', 'biz', 'name', 'pro', 'app', 'dev',
  'io', 'ai', 'co', 'me', 'tv', 'xyz', 'online', 'site', 'store', 'shop', 'link', 'click',
  'news', 'live', 'life', 'world', 'tech', 'cloud', 'host', 'page', 'space', 'website',
  'digital', 'network', 'agency', 'media', 'video', 'photo', 'photos', 'pics', 'club', 'fun',
  'game', 'games', 'play', 'social', 'community', 'forum', 'blog', 'wiki', 'best', 'top',
  'vip', 'plus', 'one', 'today', 'zone', 'land', 'house', 'home', 'work', 'team', 'group',
  'people', 'love', 'date', 'dating', 'match', 'chat', 'email', 'support', 'services',
  'solution', 'solutions', 'systems', 'studio', 'design', 'art', 'shop', 'market', 'shopping',
  'deals', 'sale', 'buy', 'cash', 'bank', 'money', 'pay', 'finance', 'investments', 'capital',
  // ülke
  'us', 'uk', 'de', 'fr', 'es', 'it', 'nl', 'pl', 'ru', 'ua', 'tr', 'eu', 'ch', 'at', 'be',
  'cz', 'se', 'no', 'dk', 'fi', 'ie', 'pt', 'gr', 'hu', 'ro', 'bg', 'hr', 'sk', 'si', 'lt',
  'lv', 'ee', 'is', 'rs', 'ba', 'mk', 'al', 'xk', 'cy', 'mt', 'lu', 'by', 'md', 'ge', 'am',
  'az', 'kz', 'uz', 'tn', 'ma', 'dz', 'eg', 'ly', 'sa', 'ae', 'qa', 'kw', 'bh', 'om', 'jo',
  'lb', 'il', 'ir', 'iq', 'pk', 'in', 'bd', 'lk', 'np', 'cn', 'hk', 'tw', 'jp', 'kr', 'sg',
  'my', 'id', 'th', 'vn', 'ph', 'mn', 'au', 'nz', 'fj', 'ca', 'mx', 'gt', 'cu', 'do', 'co',
  'pe', 'bo', 've', 'ec', 'br', 'cl', 'ar', 'uy', 'py', 'gy', 'sr', 'pa', 'cr', 'ni', 'hn',
  'sv', 'cu', 'jm', 'tt', 'za', 'ng', 'ke', 'gh', 'et', 'tz', 'ug', 'eg', 'ao', 'mz', 'zw',
  'zm', 'cm', 'ci', 'sn', 'mm', 'kh', 'la', 'bn', 'mo', 'pn', 'to', 'ws', 'vu', 'ki', 'fm',
]);

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,24}/g;

/**
 * Şemalı adres, `www.` ile başlayan adres veya bilinen TLD ile biten çıplak
 * alan adı. Karakter kümesi ASCII ile sınırlı: Türkçe kelimeler nokta ile
 * bölünüp yanlışlıkla bağlantı olmaz.
 */
const LINK_PATTERN =
  /(?:https?:\/\/|mailto:)[^\s<>"'\u0000-\u001f]+|www\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*(?::\d{2,5})?(?:\/[^\s<>"'\u0000-\u001f]*)?|[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,24}(?::\d{2,5})?(?:\/[^\s<>"'\u0000-\u001f]*)?/g;

/** Cümlenin sonunda bağlam sayılan imler; adresin parçası değildir. */
const TRAILING_NOISE = /[.,;:!?)\]}'»”"…\u00a0]+$/;
/** Ayrı bir worker/ekran istemi yerine tek mesajda işlenecek en çok bağlantı. */
const MAX_LINKS_PER_MESSAGE = 24;

function decodePercentish(value: string): string {
  return value.replace(/&(amp|#38);/gi, '&');
}

/** Adresin sonundaki nokta/parantez artığını kırpar; dengeli parantezi korur. */
function trimTrailingPunctuation(value: string): string {
  let out = value;
  for (;;) {
    const next = out.replace(TRAILING_NOISE, '');
    if (next === out) break;
    out = next;
  }
  // "(https://example.com)" gibi durumlarda kapanan parantez adresin değildir.
  if (out.endsWith(')') && !out.includes('(')) out = out.slice(0, -1);
  return out;
}

/** `localhost`, özel ağ adresleri ve yerel takma adlar tıklanabilir olmaz. */
function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\[|\]/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (/^[\d.]+$/.test(host)) {
    const octets = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!octets) return true;
    const [a, b] = [Number(octets[1]), Number(octets[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return false;
}

/**
 * Ham parçayı açılabilir bağlantıya çevirir. Geçersiz, şeması desteklenmeyen veya
 * yerel adresler `null` döner ve düz metin olarak kalır.
 */
export function toMessageLink(raw: string): MessageLink | null {
  const value = trimTrailingPunctuation(decodePercentish(raw.trim()));
  if (!value || value.length > 2048) return null;

  const isMailto = /^mailto:/i.test(value);
  const candidate = isMailto ? value.slice(7) : value;

  if (candidate.includes('@') && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}$/.test(candidate)) {
    return { raw: value, href: `mailto:${candidate.toLowerCase()}`, kind: 'email', host: candidate.split('@')[1] ?? '' };
  }

  const withScheme = /^https?:\/\//i.test(candidate)
    ? candidate
    : /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(candidate)
      ? `https://${candidate}`
      : null;
  if (!withScheme) return null;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname.includes('.')) return null;
  if (isLocalHostname(parsed.hostname)) return null;

  // Çıplak yazılmış alan adlarında üst düzey uzantı denetimi burada yapılır:
  // `new URL("https://merhaba.dunya")` geçerlidir ama ".dunya" gerçek bir TLD değil.
  const hadScheme = /^https?:\/\//i.test(candidate);
  if (!hadScheme && !candidate.startsWith('www.')) {
    const tld = parsed.hostname.split('.').pop()?.toLowerCase() ?? '';
    if (!KNOWN_TLDS.has(tld)) return null;
  }

  return { raw: value, href: parsed.toString(), kind: 'web', host: parsed.hostname.replace(/^www\./i, '') };
}

interface Range {
  start: number;
  end: number;
  value: string;
  email: boolean;
}

function collectRanges(body: string): Range[] {
  const ranges: Range[] = [];

  EMAIL_PATTERN.lastIndex = 0;
  for (let match = EMAIL_PATTERN.exec(body); match; match = EMAIL_PATTERN.exec(body)) {
    // "mailto:ad@site.com" tek parça kalsın; şema öneki adresin kendisidir.
    const before = body.slice(Math.max(0, match.index - 7), match.index);
    const prefixed = /^mailto:/i.test(before) ? 'mailto:' : '';
    ranges.push({
      start: prefixed ? match.index - prefixed.length : match.index,
      end: match.index + match[0].length,
      value: `${prefixed}${match[0]}`,
      email: true,
    });
  }

  LINK_PATTERN.lastIndex = 0;
  for (let match = LINK_PATTERN.exec(body); match; match = LINK_PATTERN.exec(body)) {
    const start = match.index;
    const end = start + match[0].length;
    // E-postanın adres kısmı ikinci kez bağlantı olmaz.
    if (ranges.some((range) => start < range.end && end > range.start)) continue;
    // Kelimenin içinde kalan eşleşmeyi atla: "openexample.com" bağlantı değildir.
    const before = body[start - 1];
    if (before && /[A-Za-z0-9@._-]/.test(before)) continue;
    ranges.push({ start, end, value: match[0], email: false });
  }

  return ranges.sort((a, b) => a.start - b.start).slice(0, MAX_LINKS_PER_MESSAGE);
}

const segmentCache = new Map<string, MessageTextSegment[]>();
const SEGMENT_CACHE_LIMIT = 240;

/** Mesaj metnini çizilecek parçalara böler (balon yeniden çizildikçe önbellekten gelir). */
export function splitMessageSegments(body: string | null | undefined): MessageTextSegment[] {
  const text = body ?? '';
  if (!text) return [];
  const hit = segmentCache.get(text);
  if (hit) return hit;

  const segments: MessageTextSegment[] = [];
  let cursor = 0;
  for (const range of collectRanges(text)) {
    const link = toMessageLink(range.value);
    if (!link) continue;
    if (range.start > cursor) segments.push({ text: text.slice(cursor, range.start), link: null });
    segments.push({ text: range.value, link });
    cursor = range.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), link: null });

  const result = segments.length ? segments : [{ text, link: null }];
  if (segmentCache.size >= SEGMENT_CACHE_LIMIT) {
    const oldest = segmentCache.keys().next().value;
    if (oldest !== undefined) segmentCache.delete(oldest);
  }
  segmentCache.set(text, result);
  return result;
}

/** Mesajdaki ilk web bağlantısı: önizleme kartı tek olduğu için yeterlidir. */
export function firstWebLink(body: string | null | undefined): MessageLink | null {
  for (const segment of splitMessageSegments(body)) {
    if (segment.link?.kind === 'web') return segment.link;
  }
  return null;
}

/**
 * Panoya kopyalanacak adres: web bağlantısında tam URL, e-postada `mailto:`
 * öneki olmadan yalın adres. Kullanıcı kopyaladığı metni başka bir yere
 * yapıştırırken önek görmez.
 */
export function linkCopyValue(link: MessageLink): string {
  if (link.kind === 'email') return link.raw.replace(/^mailto:/i, '');
  return link.href;
}

/** Uzun basma menüsünde gösterilecek bağlantılar (birden fazlaysa menü açılmaz). */
export function messageLinks(body: string | null | undefined): MessageLink[] {
  const links: MessageLink[] = [];
  for (const segment of splitMessageSegments(body)) {
    if (segment.link) links.push(segment.link);
  }
  return links;
}
