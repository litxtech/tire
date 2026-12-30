import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * "Hareketi azalt" açıkken animasyonlu yüzeyler durağan çizilir: kendi kendine
 * geçiş ve parlama döngüsü durur, içerik yine okunur. Sistem ayarı değişirse
 * anında uygulanır.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      setReduced(value);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}
