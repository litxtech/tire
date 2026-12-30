import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Cihazın "hareketi azalt" ayarını izler. Açıkken karakter animasyonları
 * durdurulur; yalnızca sabit görsel kalır.
 */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduce(Boolean(value));
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      setReduce(Boolean(value));
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduce;
}
