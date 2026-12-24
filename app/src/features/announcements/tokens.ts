/**
 * Metin içi buton (çip) token'ları: yönetici duyuru metninin İSTEDİĞİ yere
 * ⟦a1⟧ bırakır; çipin kimliği (etiket, hedef, stil) app_announcement_links'te.
 * Böylece çevirmen metni yeniden yazınca butonun yeri de metinle birlikte taşınır.
 *
 * Kırılma kuralı: etiket yoksa, hedef bozuksa veya çip pasifse token DÜZ METNE
 * dönüşür — cümlenin anlamı kaybolmaz, kırık buton görünmez.
 */

export const CHIP_OPEN = '⟦';
export const CHIP_CLOSE = '⟧';

const TOKEN_PATTERN = '[1-9][0-9]{0,2}';
const TOKEN_TEXT = new RegExp(`^${CHIP_OPEN}a${TOKEN_PATTERN}${CHIP_CLOSE}$`);
const SPLIT_PATTERN = new RegExp(`(${CHIP_OPEN}a${TOKEN_PATTERN}${CHIP_CLOSE})`, 'g');

export type ChipSegment =
  | { kind: 'text'; value: string }
  | { kind: 'chip'; token: string };

/** "Selam ⟦a1⟧ ile odaya gir" → [text, chip, text] */
export function splitChipTokens(text: string | null | undefined): ChipSegment[] {
  const value = text ?? '';
  if (!value.includes(CHIP_OPEN)) return value ? [{ kind: 'text', value }] : [];
  const parts = value.split(SPLIT_PATTERN).filter((part) => part !== '');
  const segments: ChipSegment[] = [];
  for (const part of parts) {
    if (TOKEN_TEXT.test(part)) {
      segments.push({ kind: 'chip', token: part.slice(1, -1) });
    } else {
      segments.push({ kind: 'text', value: part });
    }
  }
  return segments;
}

/** Token'ları temizler (banner/preview/-push kopyası için) — sunucudaki strip ile aynı. */
export function stripChipTokens(text: string | null | undefined): string {
  return (text ?? '')
    .replace(new RegExp(`${CHIP_OPEN}a${TOKEN_PATTERN}${CHIP_CLOSE}`, 'g'), ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

export function chipTokenExists(text: string | null | undefined, token: string): boolean {
  return (text ?? '').includes(`${CHIP_OPEN}${token}${CHIP_CLOSE}`);
}

export function tokensOf(text: string | null | undefined): string[] {
  const found = (text ?? '').match(new RegExp(`${CHIP_OPEN}a${TOKEN_PATTERN}${CHIP_CLOSE}`, 'g'));
  return found ? found.map((token) => token.slice(1, -1)) : [];
}

/** Yöneticinin çipi metne koyması için: imleç yerine bırakılacak dizgi. */
export function chipTokenValue(token: string): string {
  return `${CHIP_OPEN}${token}${CHIP_CLOSE}`;
}

/** Sıradaki boş token: a1, a2 … (en fazla 12; sunucu da kırpıyor). */
export function nextChipToken(existing: string[]): string | null {
  for (let index = 1; index <= 12; index += 1) {
    const token = `a${index}`;
    if (!existing.includes(token)) return token;
  }
  return null;
}
