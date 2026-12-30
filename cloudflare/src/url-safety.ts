/**
 * Worker'ın dışarıya açtığı istekler için ortak adres bekçisi.
 *
 * AI yapılandırması ve bağlantı önizleme aynı kuralları paylaşır: izinli şema,
 * kimlik bilgisi taşımayan adres ve kamuya açık host. Böylece sunucu tarafından
 * açılan her adres, özel ağa ya da metadata uç noktalarına yöneltilemez.
 */

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

/** Uzunluk üst sınırı: daha uzun adresler taramaya alınmaz. */
export const MAX_URL_LENGTH = 2048;

/** IPv4 adresinin kısayol/onaltılık/sekizlik biçimlerini değil, yalnızca dört sayılı biçimi çözümler. */
function isPrivateIpv4(host: string): boolean {
  // `http://2130706433/` ve `http://0177.0.0.1/` gibi kısayol/üstel biçimler
  // aynı loopback adresine çıkar; rakam ve noktadan oluşan host site değildir.
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return /^[\d.]+$/.test(host);
  if (host.split(".").some((label) => label.length > 1 && label.startsWith("0"))) return true;
  const octets = [Number(ipv4[1]), Number(ipv4[2]), Number(ipv4[3]), Number(ipv4[4])];
  if (octets.some((part) => part > 255)) return true;
  const [a, b] = [octets[0], octets[1]];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

/** IPv6 (köşeli parantezleri soyulmuş, küçük harfli) adresin özel/ayrılmış olup olmadığı. */
function isPrivateIpv6(host: string): boolean {
  // Bölge kimliği (`fe80::1%25eth0`) ve açık adres biçimi dışındaki her şey şüpheli.
  const bare = host.split("%")[0];
  if (bare === "::" || bare === "::1") return true;
  // IPv4-gömülü biçimler: `::ffff:127.0.0.1` ve `::ffff:7f00:1`
  const mappedDotted = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(bare);
  if (mappedDotted) return isPrivateIpv4(mappedDotted[1]);
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(bare);
  if (mappedHex) {
    const high = Number.parseInt(mappedHex[1], 16);
    const low = Number.parseInt(mappedHex[2], 16);
    const ipv4 = `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
    return isPrivateIpv4(ipv4);
  }
  const firstGroup = bare.split(":")[0];
  if (!/^[0-9a-f]{1,4}$/.test(firstGroup)) return true;
  const first = Number.parseInt(firstGroup, 16);
  // fc00::/7 benzersiz yerel, fe80::/10 bağlantı-yerel, ff00::/8 çoklu yayın.
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xff00) === 0xff00) return true;
  // ::ffff:0:0/96 ve ::/96 gömülü IPv4 aralıkları
  if (bare.startsWith("::ffff:") || bare.startsWith("::0:")) return true;
  return false;
}

/** loopback, RFC1918, link-local, IPv6 benzersiz-yerel ve servis adları. */
export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    return true;
  }
  // İki nokta içeren host IPv6'dır; alan adlarını (ör. fc-ornek.com) etkilemez.
  if (host.includes(":")) return isPrivateIpv6(host);
  return isPrivateIpv4(host);
}

/**
 * `raw` adresini doğrular ve normalleştirir. `base` verilirse göreli adresler
 * onun üstüne çözülmeye çalışılır (ör. sayfadaki `og:image` değeri).
 * İzinli olmayan şema, kullanıcı adı/şifre, boş veya özel host → null.
 */
export function safePublicUrl(raw: string | null | undefined, base?: string | URL): URL | null {
  const value = raw?.trim();
  if (!value || value.length > MAX_URL_LENGTH || /\s/.test(value)) return null;
  let parsed: URL | null = null;
  try {
    parsed = base ? new URL(value, base) : new URL(value);
  } catch {
    parsed = null;
  }
  if (!parsed) return null;
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname) return null;
  if (isPrivateHostname(parsed.hostname)) return null;
  return parsed;
}
