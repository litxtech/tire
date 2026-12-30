import type { ChatMessage } from '@/features/messages/types';

/**
 * Sunucunun mesajı yazdığı dil kodunu uygulamanın dil kodlarına eşler:
 * 'fil'/'tl' → 'fil', 'in' → 'id', diğerleri ilk iki harf.
 */
export function normalizeFastcoinLang(value: string | null | undefined): string {
  const raw = (value ?? '').trim().toLowerCase();
  if (!raw) return 'en';
  if (raw.startsWith('fil') || raw.startsWith('tl')) return 'fil';
  const two = raw.slice(0, 2);
  if (two === 'in') return 'id';
  return two;
}

/**
 * Fastcoin kartı mesajı sunucuda hedef dilde yazıldıysa true döner. Bu
 * mesajlar için istemci çevirisi (LLM) çağrılmaz; gövde zaten hedef dildedir.
 * Sunucu yalnızca kendi ürettiği sabit metinlerde `lang` etiketi koyar;
 * panelden yazılmış özel metinlerde etiket yoktur ve çevrilmeye devam eder.
 */
export function isSellerMessageLocalizedFor(
  message: Pick<ChatMessage, 'sellerOffer'>,
  targetLanguage: string
): boolean {
  const lang = message.sellerOffer?.lang;
  if (!lang) return false;
  return normalizeFastcoinLang(lang) === normalizeFastcoinLang(targetLanguage);
}
