import { Linking } from 'react-native';

/**
 * Bölge sorumlusu WhatsApp hattı. Numara uluslararası biçimde, "+" ve
 * boşluk olmadan tutulur; ekranda okunabilir biçimde gösterilir.
 */
export const SUPPORT_WHATSAPP_NUMBER = '905324494374';
export const SUPPORT_WHATSAPP_DISPLAY = '+90 532 449 43 74';

/** WhatsApp sohbet bağlantısı; mesaj verilirse hazır metinle açılır. */
export function whatsappSupportUrl(message?: string): string {
  const base = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}`;
  const text = message?.trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * WhatsApp'ı (veya kurulu değilse web sürümünü) açar. Uygulama dışı bir
 * bağlantı olduğu için hata uygulamayı etkilemez.
 */
export function openWhatsAppSupport(message?: string): void {
  void Linking.openURL(whatsappSupportUrl(message)).catch(() => undefined);
}
