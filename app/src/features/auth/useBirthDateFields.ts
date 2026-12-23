import { useCallback, useMemo, useState } from 'react';
import { birthDateToISO, isoToParts, type BirthParts } from './validation';

/**
 * Kayıt ve profili tamamlama ekranlarındaki doğum tarihi durumu.
 *
 * Tarihi belirleme yolu tek yerden olur: BirthDateField alt çekmecesi seçip
 * `setISO` ile yazar. Eskiden burada GG / AA / YYYY alanlarına serbest yazım
 * vardı ve yazım sırasında uygulanan 18 yaş kırpaması alanları bozuyordu; o yol
 * kaldırıldı, sınırlar artık seçicinin listelerinde garanti edilir.
 */
export function useBirthDateFields(initial: Partial<BirthParts> = {}) {
  const [parts, setParts] = useState<BirthParts>({
    day: initial.day ?? '',
    month: initial.month ?? '',
    year: initial.year ?? '',
  });

  const iso = useMemo(() => birthDateToISO(parts.day, parts.month, parts.year), [parts]);

  /** Çekmeceden seçilen tam ISO tarihi (YYYY-AA-GG) yazar. */
  const setISO = useCallback((next: string) => {
    setParts(isoToParts(next));
  }, []);

  return { day: parts.day, month: parts.month, year: parts.year, iso, setISO };
}
