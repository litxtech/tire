/**
 * Ülke bayrağının PNG kaynağı.
 *
 * Uygulamada bayrak görseli demetlenmiyor (249 bayrak ~5 MB eder); bunun yerine
 * herkese açık ve Cloudflare üzerinden servis edilen flagcdn.com kullanılıyor.
 * Düz renkli bayrak PNG'leri w1280 için bile 1-25 KB arasıdır ve expo-image
 * "memory-disk" belleğiyle cihaza bir kez iner. Bilinmeyen kod 404 döner;
 * FlagBackdrop bunu sessizce zemine düşerek karşılar.
 *
 * Yalnızca iki harfli ISO 3166-1 alfa-2 kodu gönderilir, kişisel veri taşınmaz.
 */
export function flagImageUrl(code: string | null | undefined, width = 1280): string | null {
  const cc = (code ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  if (cc.length !== 2) return null;
  return `https://flagcdn.com/w${width}/${cc.toLowerCase()}.png`;
}

/** Profilde kullanılabilir bir ülke kodu var mı (kapak bayrağı için). */
export function hasFlagCode(code: string | null | undefined): boolean {
  return /^[A-Za-z]{2}$/.test((code ?? '').trim());
}
