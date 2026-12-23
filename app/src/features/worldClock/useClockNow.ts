import { useClockMinute, useClockSecond } from './clockTicker';

/**
 * Saniye başına hizalanmış tek zamanlayıcı; tüm saatler cihazda hesaplanır.
 * Ekran odakta değilken ya da uygulama arka plandayken zamanlayıcı durur.
 * `enabled` false ise (ör. ekran dışındaki karo) abone olunmaz.
 */
export function useClockNow(enabled = true): number {
  return useClockSecond(enabled);
}

/**
 * Dakika başına hizalanmış zamanlayıcı. Ofset, tarih ve gün/gece evresi gibi
 * dakikada bir değişen parçalar için kullanılır; saniyelik metin kadar sık
 * yeniden çizim tetiklemez.
 */
export function useClockMinuteNow(enabled = true): number {
  return useClockMinute(enabled);
}
