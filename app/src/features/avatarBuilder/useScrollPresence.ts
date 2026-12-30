import { useCallback, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * Bir sayfanın üstündeki karakter sahnesinin kaydırmayla ekrandan çıkıp
 * çıkmadığını izler. Eşik aşıldığında yalnızca bir kez durum değiştirir;
 * her kaydırma karesinde yeniden çizim tetiklemez. Sahne görünmezken
 * `present` false olur ve canlı karakter videosu duraklatılır.
 */
export function useScrollPresence(threshold: number): {
  present: boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
} {
  const [present, setPresent] = useState(true);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = event.nativeEvent.contentOffset.y < threshold;
      setPresent((prev) => (prev === next ? prev : next));
    },
    [threshold]
  );
  return { present, onScroll };
}
