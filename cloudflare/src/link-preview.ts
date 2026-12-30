/**
 * Mesaj bağlantısı önizlemesi (link unfurl).
 *
 * Neden istemcide değil de burada:
 * - Kullanıcının aygıtı üçüncü taraf siteye doğrudan bağlantı kurmaz; IP adresi
 *   ve oturum başlıkları o siteye görünmez. Yalnızca temiz metadata döner.
 * - Aygıttan gelen istekler çoğu CDN tarafından bot (`okhttp`, `CFNetwork`)
 *   olarak engellenir; burada tarayıcı benzeri bir istek başlığı kullanılır.
 * - İndirilen gövde burada sınırlanır (yalnızca `<head>` çevresi) ve istemciye
 *   ham HTML hiç gitmez.
 *
 * Bu modül ham HTML'i çözümlemez; yalnızca og:/twitter:/meta etiketlerinden
 * başlık, açıklama, görsel, alan adı ve simge çıkarır.
 */

import { allowRate } from "./ratelimit";
import { isPrivateHostname, safePublicUrl } from "./url-safety";

export interface LinkPreviewPayload {
  /** İstemcinin istediği, normalize edilmiş adres. */
  url: string;
  /** Yönlendirmeler sonrası varılan adres; okunamazsa null. */
  final_url: string | null;
  title: string | null;
  description: string | null;
  image: string | null;
  site_name: string | null;
  favicon: string | null;
  /** Başarısızlık nedeni: invalid_url | fetch_failed | not_html | blocked. */
  reason: string | null;
}

const FETCH_TIMEOUT_MS = 6_000;
/** İzlenen en fazla yönlendirme sayısı. */
const MAX_REDIRECTS = 5;
/** `<head>` normalde ilk birkaç kilobaytta biter; tamamını indirmenin anlamı yok. */
const MAX_FETCH_BYTES = 220_000;
const MAX_TITLE = 180;
const MAX_DESCRIPTION = 320;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Olumsuz sonuçlar da kısa süre tutulur; başarısız site her mesajda tekrar denenmez. */
const NEGATIVE_TTL_MS = 15 * 60 * 1000;
const CACHE_LIMIT = 400;
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60_000;

/**
 * CDN'lerin "bot değil" diye kabul ettiği düz bir Safari mobil başlığı.
 * Googlebot gibi görünmek istemiyoruz: bazı siteler yalnızca arama motoru
 * botlarına tam HTML verir, bu da kullanıcı için yanlış önizleme üretir.
 */
const USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

const META_TAGS = /<meta\b[^>]*>/gi;
const LINK_TAGS = /<link\b[^>]*>/gi;
const TITLE_TAG = /<title\b[^>]*>([\s\S]{0,4096}?)<\/title>/i;
const TAG_STRIP = /<[^>]+>/g;
const WHITESPACE = /\s+/g;

const ATTR_PATTERNS: Record<string, RegExp> = {
  property: /\bproperty\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
  name: /\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
  itemprop: /\bitemprop\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
  content: /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
  href: /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
  rel: /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i,
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
  bull: "•",
  trade: "™",
  reg: "®",
  copy: "©",
  euro: "€",
  pound: "£",
  deg: "°",
  times: "×",
};

function attr(tag: string, key: keyof typeof ATTR_PATTERNS): string | null {
  const match = ATTR_PATTERNS[key].exec(tag);
  const value = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
  return value || null;
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]{1,6});/gi, (_all, hex: string) => codePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d{1,7});/g, (_all, dec: string) => codePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z#][a-z0-9]{1,10});/gi, (all, named: string) => {
      const hit = NAMED_ENTITIES[named.toLowerCase()];
      return hit ?? all;
    });
}

function codePoint(value: number): string {
  if (!Number.isFinite(value) || value <= 0 || value > 0x10ffff) return " ";
  try {
    return String.fromCodePoint(value);
  } catch {
    return " ";
  }
}

/** Etiket artığı, kontrol karakteri ve gereksiz boşluk temizliği + uzunluk sınırı. */
function cleanText(value: string | null, limit: number): string | null {
  if (!value) return null;
  const text = decodeEntities(value.replace(TAG_STRIP, " "))
    // Kontrol karakterleri (IRC/klavye kaçışları) arayüze taşınmasın.
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(WHITESPACE, " ")
    .trim();
  if (!text) return null;
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

/** `<meta>` etiketlerini bir kez tarayıp küçük yazılmış anahtar → ilk değer haritası. */
function collectMeta(head: string): Map<string, string> {
  const found = new Map<string, string>();
  META_TAGS.lastIndex = 0;
  for (let tag = META_TAGS.exec(head); tag; tag = META_TAGS.exec(head)) {
    const key = (attr(tag[0], "property") ?? attr(tag[0], "name") ?? attr(tag[0], "itemprop") ?? "")
      .toLowerCase()
      .trim();
    if (!key || found.has(key)) continue;
    const value = attr(tag[0], "content");
    if (value) found.set(key, value);
  }
  return found;
}

function firstOf(meta: Map<string, string>, keys: string[]): string | null {
  for (const key of keys) {
    const value = meta.get(key);
    if (value && value.trim()) return value;
  }
  return null;
}

/** Görsel adresi yalnızca mutlak http(s) ise kullanılır; `data:` ve SVG elenir. */
function usableImageUrl(raw: string | null, base: string): string | null {
  const url = safePublicUrl(raw, base);
  if (!url) return null;
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const path = url.pathname.toLowerCase();
  // expo-image uzak .svg'yi çözemez; önizleme görseli olarak işe yaramaz.
  if (path.endsWith(".svg")) return null;
  return url.toString().slice(0, 2048);
}

/**
 * `<link rel="icon">` / `apple-touch-icon` adresi. `.ico` tercih edilmez:
 * UIImage ve Android görüntü çözücuları ICO gömüsünü çoğu zaman açamaz.
 */
function usableFaviconUrl(head: string, base: string): string | null {
  let appleTouch: string | null = null;
  let png: string | null = null;
  LINK_TAGS.lastIndex = 0;
  for (let tag = LINK_TAGS.exec(head); tag; tag = LINK_TAGS.exec(head)) {
    const rel = (attr(tag[0], "rel") ?? "").toLowerCase();
    if (!rel.includes("icon")) continue;
    const href = attr(tag[0], "href");
    const url = safePublicUrl(href, base);
    if (!url) continue;
    const value = url.toString().slice(0, 2048);
    const path = url.pathname.toLowerCase();
    if (rel.includes("apple-touch-icon")) {
      appleTouch = appleTouch ?? value;
      continue;
    }
    if (path.endsWith(".ico") || path.endsWith(".svg")) continue;
    png = png ?? value;
  }
  return png ?? appleTouch;
}

/**
 * Saf çözümleyici: hiç ağa çıkmaz, bu yüzden çevrimdışı test edilebilir.
 * `html` yalnızca `<head>` çevresi olsa bile çalışır.
 */
export function extractLinkPreviewMeta(
  html: string,
  baseUrl: string
): Omit<LinkPreviewPayload, "url" | "reason"> {
  const lower = html.toLowerCase();
  const headEnd = lower.indexOf("</head>");
  const head = headEnd === -1 ? html.slice(0, MAX_FETCH_BYTES) : html.slice(0, headEnd + 7);
  const base = safePublicUrl(baseUrl);
  if (!base) {
    return { final_url: null, title: null, description: null, image: null, site_name: null, favicon: null };
  }
  const meta = collectMeta(head);

  // Sıra: sosyal önizleme etiketi → sayfa başlığı. og:site_name başlık olarak
  // değil, kartın üstündeki alan adı satırında gösterilir.
  const ogTitle = cleanText(firstOf(meta, ["og:title", "twitter:title", "dcterms.title"]), MAX_TITLE);
  const title = ogTitle ?? cleanText(TITLE_TAG.exec(head)?.[1] ?? null, MAX_TITLE);

  const description = cleanText(
    firstOf(meta, [
      "og:description",
      "og:description:content",
      "twitter:description",
      "description",
      "dcterms.description",
    ]),
    MAX_DESCRIPTION
  );

  const image = usableImageUrl(
    firstOf(meta, [
      "og:image:secure_url",
      "og:image:url",
      "og:image",
      "twitter:image:src",
      "twitter:image",
    ]),
    base.toString()
  );

  const siteNameRaw = firstOf(meta, ["og:site_name"]);
  const host = base.hostname.toLowerCase().replace(/^www\./, "");
  const siteName = cleanText(siteNameRaw, 60) ?? host;

  return {
    final_url: base.toString(),
    title: title ?? null,
    description,
    image,
    site_name: siteName,
    favicon: usableFaviconUrl(head, base.toString()),
  };
}

/** Yönlendirme ve imla farklarını tek anahtarda birleştirir. */
export function normalizePreviewKey(url: URL): string {
  const pathname = url.pathname === "/" ? "/" : url.pathname.replace(/\/+$/, "");
  return `${url.hostname.toLowerCase().replace(/^www\./, "")}${pathname}${url.search}`;
}

interface CacheEntry {
  payload: LinkPreviewPayload;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function remember(key: string, payload: LinkPreviewPayload): void {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const ttl = payload.title || payload.description || payload.image ? CACHE_TTL_MS : NEGATIVE_TTL_MS;
  cache.set(key, { payload, expiresAt: Date.now() + ttl });
}

/** `<head>` görünene kadar akışı okur; sınır aşılırsa bağlantı kesilir. */
async function readHead(res: Response): Promise<string> {
  const body = res.body;
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false, ignoreBOM: false });
  let html = "";
  let bytes = 0;
  try {
    while (bytes < MAX_FETCH_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value?.byteLength ?? 0;
      html += decoder.decode(value, { stream: true });
      if (html.toLowerCase().includes("</head>")) break;
    }
  } catch {
    // yarıda kalan akışta okunan bölüm yine de işe yarar.
  } finally {
    try {
      await reader.cancel();
    } catch {
      // iptal edilemeyen gövde sessizce bırakılır
    }
  }
  return html;
}

export async function buildLinkPreview(rawUrl: string): Promise<LinkPreviewPayload> {
  const target = safePublicUrl(rawUrl);
  const url = target?.toString() ?? rawUrl.trim().slice(0, 2048);
  if (!target) {
    return { url, final_url: null, title: null, description: null, image: null, site_name: null, favicon: null, reason: "invalid_url" };
  }

  // Yönlendirmeler elle izlenir: her adım kendi başına kamuya açık adres
  // doğrulamasından geçer. Böylece dışarıya açık bir site önce özel bir
  // adrese yönlendirip Worker'ı iç ağa istek atmaya zorlayamaz.
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  let current: URL = target;
  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let next: Response;
    try {
      next = await fetch(current.toString(), {
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.8",
        },
        redirect: "manual",
        signal,
      });
    } catch {
      return { url, final_url: null, title: null, description: null, image: null, site_name: null, favicon: null, reason: "fetch_failed" };
    }
    if (next.status >= 300 && next.status < 400 && next.headers.get("location")) {
      try {
        await next.body?.cancel();
      } catch {
        // gövdesiz yönlendirme yanıtı
      }
      if (hop === MAX_REDIRECTS) {
        return { url, final_url: null, title: null, description: null, image: null, site_name: null, favicon: null, reason: "fetch_failed" };
      }
      const location = next.headers.get("location") ?? "";
      const resolved = safePublicUrl(location, current);
      if (!resolved) {
        return { url, final_url: null, title: null, description: null, image: null, site_name: null, favicon: null, reason: "blocked" };
      }
      current = resolved;
      continue;
    }
    res = next;
    break;
  }
  if (!res) {
    return { url, final_url: null, title: null, description: null, image: null, site_name: null, favicon: null, reason: "fetch_failed" };
  }

  const landed = current;
  if (isPrivateHostname(landed.hostname)) {
    return { url, final_url: null, title: null, description: null, image: null, site_name: null, favicon: null, reason: "blocked" };
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (res.status >= 400 || (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType))) {
    return {
      url,
      final_url: landed.toString(),
      title: null,
      description: null,
      image: null,
      site_name: null,
      favicon: null,
      reason: res.status >= 400 ? "fetch_failed" : "not_html",
    };
  }

  const html = await readHead(res);
  const meta = extractLinkPreviewMeta(html, landed.toString());
  const hasContent = Boolean(meta.title || meta.description || meta.image);
  return { url, ...meta, reason: hasContent ? null : "not_html" };
}

function emptyPayload(url: string, reason: string): LinkPreviewPayload {
  return {
    url,
    final_url: null,
    title: null,
    description: null,
    image: null,
    site_name: null,
    favicon: null,
    reason,
  };
}

/**
 * `GET /link/preview?u=<adres>` — oturumlu, kullanıcı başına hız sınırlı.
 * Yanıt her zaman 200 döner; metadata bulunamadığında alanlar null ve
 * `reason` dolu olur, istemci böylece kart çizmeden bağlantıyı tıklanabilir bırakır.
 */
export async function handleLinkPreview(url: URL, userId: string): Promise<Response> {
  const requested = url.searchParams.get("u");
  const target = safePublicUrl(requested);
  if (!target) return jsonResponse(emptyPayload("", "invalid_url"), 400);
  if (!allowRate(`link-preview:${userId}`, RATE_LIMIT, RATE_WINDOW_MS)) {
    return jsonResponse(emptyPayload(target.toString(), "rate_limited"), 429);
  }

  const key = normalizePreviewKey(target);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return jsonResponse(hit.payload);
  cache.delete(key);

  const payload = await buildLinkPreview(target.toString());
  remember(key, payload);
  return jsonResponse(payload);
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=300",
    },
  });
}
