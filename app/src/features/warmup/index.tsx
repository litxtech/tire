import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect } from 'react';

/**
 * Açılış ısınması: uygulamada kullanılan iki ikon yazı tipi (Ionicons ve
 * MaterialCommunityIcons) açılış kaplaması görünürken, ilk ekran çizilmeden
 * önce belleğe alınır.
 *
 * Neden: her ikon bileşeni kendi kurulumunda yazı tipini ayrıca ister ve hazır
 * olana kadar boş çizer. Önden yükleme sayesinde ilk ekrandaki ikonlar ilk
 * karede yerinde görünür; yüzlerce ikonun tek tek yeniden çizilmesi (titreme)
 * ve açılışta ek yük oluşmaz. Yükleme başarısız olsa bile ikon bileşenleri
 * kendi içinde yeniden dener; bu yüzden hata sessizce yutulur.
 */
let fontsWarm = false;

export function warmUpIconFonts(): void {
  if (fontsWarm) return;
  fontsWarm = true;
  void Ionicons.loadFont().catch(() => undefined);
  void MaterialCommunityIcons.loadFont().catch(() => undefined);
}

/** Görsel çıktısı yoktur; kök düzende bir kez bağlanır. */
export function StartupWarmup(): null {
  useEffect(() => {
    warmUpIconFonts();
  }, []);
  return null;
}
