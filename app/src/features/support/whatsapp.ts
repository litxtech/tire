import { Linking } from 'react-native';

/**
 * Bölge sorumlusu WhatsApp hattı. Numara `support_channels` tablosundaki
 * `whatsapp` kanalından (`https://wa.me/<numara>`) gelir; yönetici panelinden
 * dilediği zaman değiştirilebilir. Aşağıdaki varsayılan yalnızca sunucudan
 * henüz değer alınamadığında / önbellek boşken kullanılır.
 */
export const DEFAULT_SUPPORT_WHATSAPP_NUMBER = '905324494374';

/**
 * Telefon girdisini wa.me biçimindeki rakamlara çevirir.
 * "+90 532 449 43 74", "0090...", "0532 449 43 74" ve "905324494374"
 * biçimleri kabul edilir; geçersizse null döner.
 */
export function normalizeWhatsAppNumber(input: string | null | undefined): string | null {
  if (typeof input !== 'string') return null;
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Yerel yazım (0 532 ...) uluslararası biçime çevrilir.
  if (digits.length === 11 && digits.startsWith('0')) digits = `90${digits.slice(1)}`;
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  return digits;
}

/** wa.me bağlantısından numarayı çıkarır. Geçersizse null. */
export function whatsAppNumberFromUrl(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  const match = url.trim().match(/^https:\/\/wa\.me\/(\d{8,15})\/?$/i);
  return match ? normalizeWhatsAppNumber(match[1]) : null;
}

/** Numarayı okunabilir biçimde gösterir (+90 532 449 43 74). */
export function formatWhatsAppDisplay(number: string): string {
  const digits = (number ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('90') && digits.length === 12) {
    return `+90 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`;
  }
  return `+${digits}`;
}

/**
 * Provider dışından (olay işleyicileri, yardımcı fonksiyonlar) okunan senkron
 * ayna. SupportChannelsProvider sunucudan/önbellekten gelen numarayı buraya
 * yazar; provider yoksa varsayılan numara kullanılır.
 */
let currentSupportNumber: string = DEFAULT_SUPPORT_WHATSAPP_NUMBER;

/** Provider yeni numarayı aldığında senkron aynayı günceller. */
export function setSupportWhatsAppNumberSync(number: string | null | undefined): void {
  currentSupportNumber = normalizeWhatsAppNumber(number) ?? DEFAULT_SUPPORT_WHATSAPP_NUMBER;
}

/** Etkin destek WhatsApp numarası (rakamlar, ülke kodu dahil). */
export function getSupportWhatsAppNumber(): string {
  return currentSupportNumber;
}

/** WhatsApp sohbet bağlantısı; mesaj verilirse hazır metinle açılır. */
export function whatsappSupportUrl(message?: string, number?: string): string {
  const digits = normalizeWhatsAppNumber(number) ?? currentSupportNumber;
  const base = `https://wa.me/${digits}`;
  const text = message?.trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * WhatsApp'ı (veya kurulu değilse web sürümünü) açar. Uygulama dışı bir
 * bağlantı olduğu için hata uygulamayı etkilemez.
 */
export function openWhatsAppSupport(message?: string, number?: string): void {
  void Linking.openURL(whatsappSupportUrl(message, number)).catch(() => undefined);
}
