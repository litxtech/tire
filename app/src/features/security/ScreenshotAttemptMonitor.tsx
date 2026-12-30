import { addScreenshotListener } from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import {
  isAdminAccountCached,
  isAdminScreenshotSurfaceFree,
  loadAdminAccountStatus,
} from './adminCaptureAccess';
import { buildScreenshotAttemptPayload } from './captureContext';

/**
 * Oturum açıkken ekran görüntüsü olaylarını dinler ve sunucuya deneme kaydı
 * gönderir. Tek global dinleyici vardır; ekranlar yalnızca odaktaki bağlamı
 * (hangi sohbet/çağrı/fotoğraf) yayınlar. Ağ hatası kullanıcı akışını bozmaz.
 *
 * Yönetici hesaplarda sohbet ve canlı görüşme ekranlarında ekran görüntüsü
 * serbesttir; bu yüzeylerde alınan görüntüler deneme kaydı olarak yazılmaz.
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
    void loadAdminAccountStatus(userId);

    try {
      subscription = addScreenshotListener(() => {
        if (!active) return;
        const payload = buildScreenshotAttemptPayload();
        if (isAdminAccountCached(userId) && isAdminScreenshotSurfaceFree(payload.p_surface)) {
          return;
        }
        void supabase
          .rpc('report_screenshot_attempt', payload)
          .then(
            () => undefined,
            () => undefined
          );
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
