import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { captureMyLocation } from './autoLocation';

/**
 * Kullanıcı uygulamaya girdiğinde ve uygulama ön plana döndüğünde cihaz
 * konumunu admin haritası için kaydeder. Konum izni verilmemişse sessizce
 * bekler; izin akışını CountryAutoFill ile ortak kapı yönetir.
 */
export function AutoLocationTracker() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const wasActiveRef = useRef(AppState.currentState === 'active');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // Konum kaydı admin haritası içindir; soğuk açılışta ilk kare ve ağ
    // istekleriyle yarışmaması için kısa süre ertelenir.
    const startupTimer = setTimeout(() => {
      if (!cancelled) void captureMyLocation({ force: true });
    }, 1_500);
    const subscription = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      const becameActive = active && !wasActiveRef.current;
      wasActiveRef.current = active;
      if (becameActive) void captureMyLocation();
    });
    return () => {
      cancelled = true;
      clearTimeout(startupTimer);
      subscription.remove();
    };
  }, [userId]);

  return null;
}
