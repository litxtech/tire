/** Sunucudaki jsonb yerelleştirme nesnesinden aktif dilde metin seçer. */
export function localized(value: string | Record<string, string> | null | undefined, language: string): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  const direct = value[language];
  if (typeof direct === 'string' && direct.trim()) return direct;
  const english = value.en;
  if (typeof english === 'string' && english.trim()) return english;
  const turkish = value.tr;
  if (typeof turkish === 'string' && turkish.trim()) return turkish;
  const first = Object.values(value).find((item) => typeof item === 'string' && item.trim());
  return typeof first === 'string' ? first : '';
}
