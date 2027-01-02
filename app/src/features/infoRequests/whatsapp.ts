/**
 * WhatsApp numarası taleplerinin ortak yardımcıları. Sunucudaki
 * `normalize_whatsapp_number` kuralının aynısıdır; yalnız istemcide erken
 * uyarı ve gönderim öncesi sadeleştirme için kullanılır.
 *
 * Kural: baş/son boşluk atılır; yalnız rakam, `+`, boşluk, parantez, nokta ve
 * tire kabul edilir. `00` ile başlayan numara `+`ya çevrilir. `+` yalnız başta
 * olabilir. 8–15 rakam zorunludur. Geçersizse `null` döner.
 */
export function normalizeWhatsappNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[^0-9+() .-]/.test(trimmed)) return null;
  let compact = trimmed.replace(/[^0-9+]/g, '');
  if (compact.startsWith('00')) compact = `+${compact.slice(2)}`;
  let digits: string;
  if (compact.startsWith('+')) {
    if (compact.slice(1).includes('+')) return null;
    digits = compact.slice(1);
  } else {
    if (compact.includes('+')) return null;
    digits = compact;
  }
  if (!/^\d{8,15}$/.test(digits)) return null;
  return compact.startsWith('+') ? `+${digits}` : digits;
}

export function isWhatsappAnswerValid(raw: string): boolean {
  return normalizeWhatsappNumber(raw) !== null;
}
