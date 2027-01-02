import { addScreenshotListener } from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import {
  isAdminAccountCached,
  isAdminScreenshotSurfaceFree,
  resolveAdminAccountStatus,
} from './adminCaptureAccess';
import { buildScreenshotAttemptPayload } from './captureContext';

/**
 * Oturum açıkken ekran görüntüsü olaylarını dinler ve sunucuya deneme kaydı
 * gönderir. Tek global dinleyici vardır; ekranlar yalnızca odaktaki bağlamı
 * (hangi sohbet/çağrı/fotoğraf) yayınlar. Ağ hatası kullanıcı akışını bozmaz.
 *
 * Yönetici hesaplarda `ADMIN_FREE_SCREENSHOT_SURFACES` listesindeki ekranlarda
 * (sohbet, canlı görüşme, sohbet listesi/yeni sohbet, bildirimler) ekran
 * görüntüsü serbesttir; bu yüzeylerde alınan görüntüler deneme kaydı olarak
 * yazılmaz.
 *
 * Platform notu: Android 14+'ta FLAG_SECURE açık ekranlarda sistem yakalama
 * geri bildirimi üretmez; iOS'ta güvenli canvas ekran görüntüsünü boşaltır ama
 * bildirim yine tetiklenir. Kayıt bu nedenle en iyi çaba (best-effort) niteliğindedir.
 */
export function ScreenshotAttemptMonitor() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId || Platform.OS === 'web') return undefined;
    let active = true;
    let subscription: { remove: () => void } | null = null;
    void resolveAdminAccountStatus(userId);

    try {
      subscription = addScreenshotListener(() => {
        if (!active) return;
        const payload = buildScreenshotAttemptPayload();
        const report = () => {
          if (!active) return;
          void supabase
            .rpc('report_screenshot_attempt', payload)
            .then(
              () => undefined,
              () => undefined
            );
        };
        // Özel fotoğraf yüzeyleri yöneticilerde de serbest değildir.
        if (!isAdminScreenshotSurfaceFree(payload.p_surface)) {
          report();
          return;
        }
        // Yönetici hesap sohbet/canlı görüşme/gelen kutusu gibi yüzeylerde
        // serbesttir; deneme kaydı bile yazılmaz. Bilgi henüz önbellekte
        // değilse (ör. uygulama açılır açılmaz alınan ilk kare) kaydı
        // göndermeden önce doğrula.
        if (isAdminAccountCached(userId)) return;
        void resolveAdminAccountStatus(userId).then((status) => {
          if (status.isAdmin) return;
          report();
        });
      });
    } catch {
      return undefined;
    }

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [userId]);

  return null;
}
