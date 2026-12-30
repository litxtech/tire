import { useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';

/**
 * Ekran gerçekten terk edildiğinde (başka sekmeye geçiş ya da üstüne sayfa
 * açılması) çalışan geri yükleme kancası.
 *
 * Keşfet bir sekme olduğu için ekrandan ayrılınca bileşen unmount olmaz; arama
 * ve filtreler taşınır ve kullanıcı döndüğünde yarım kalmış filtrelerle boşalmış
 * bir liste görür. Gezinmenin `blur` olayı hem sekme değişiminde hem yığına
 * itilen sayfalarda ateşlendiği için tek noktadan temizlik burada yapılır.
 *
 * `onLeave` her yenişinde güncellenir, dinleyici yalnızca gezinme nesnesi
 * değiştiğinde yeniden bağlanır: böylece arama kutusuna yazmak dinleyici
 * kalabalığı üretmez.
 */
export function useResetOnLeave(onLeave: () => void): void {
  const navigation = useNavigation();
  const handler = useRef(onLeave);

  useEffect(() => {
    handler.current = onLeave;
  }, [onLeave]);

  useEffect(
    () => navigation.addListener('blur', () => handler.current()),
    [navigation]
  );
}
