import { useEffect, useState } from 'react';

/** Saniye başına hizalanmış tek zamanlayıcı; tüm saatler cihazda hesaplanır. */
export function useClockNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 1000 - (Date.now() % 1000) + 8;
      timer = setTimeout(() => {
        if (cancelled) return;
        setNow(Date.now());
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
  return now;
}
