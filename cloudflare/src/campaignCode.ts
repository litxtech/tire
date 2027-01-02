/**
 * Kampanya kodu doğrulaması (uygulama kampanya pencereleri ve sunucu
 * kampanyaları aynı biçimi kullanır). Geçersiz veya boş değer satın almayı
 * engellemez; yalnızca atıf eklenmez.
 */
const CAMPAIGN_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,63}$/;

export function normalizeCampaignCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim().toLowerCase();
  return clean.length >= 3 && clean.length <= 64 && CAMPAIGN_CODE_PATTERN.test(clean)
    ? clean
    : null;
}
