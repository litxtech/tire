import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/features/featureControls';
import { startSpeedMonitor } from '@/features/network/speed';
import { recordDailyActivity, registerDevice } from '@/features/tasks/api';
import { supabase } from '@/services/supabase';
import { markPresenceOffline, touchPresence } from './api';
import { resetLatencySamples } from './latency';

const HEARTBEAT_MS = 60_000;

/**
 * Ön planda 60 sn'de bir presence tazeler; uygulamadan çıkışta anında çevrimdışı
 * yapar. Efekt kullanıcı KİMLİĞİNE bağlıdır: aynı hesabın oturum tazelemesi
 * (yeni `user` nesnesi) kalp atışını durdurup yeniden başlatmaz.
 *
 * Hesap değişiminde (yönetici hesap takası, kayıtlı hesap geçişi) istemci
 * oturumu React'e haber verilmeden ÖNCE yeni hesaba geçer. Bu yüzden eski
 * efektin temizliğinde koşulsuz `markPresenceOffline` çağrılmaz: o çağrı yeni
 * hesabın belirteciyle gidip YENİ hesabı 3 dk geriye atar ve çevrimiçi
 * görünmesini engellerdi (hayalet hesap). Temizlik yalnızca oturum hâlâ aynı
 * kullanıcıya aitse çevrimdışı işaretler; gerçek çıkışlarda AuthContext zaten
 * oturum silinmeden önce işaretler.
 */
export function PresenceHeartbeat() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const networkSpeedOn = useFeature('app.network_speed');

  // İnternet hızı ölçümü: kenar göstergesi kaldırıldı ama kartlardaki/profil
  // sayfasındaki internet rozeti GERÇEK ölçümle beslenir. Ölçüm döngüsü
  // giriş yapılmışken ve özellik açıkken çalışır (48 KB / 75 sn, yalnızca ön
  // planda); sonuçlar zaten giden presence kalp atışıyla sunucuya bildirilir,
  // ek istek doğurmaz. Çıkışta/özellik kapanınca döngü tamamen durur.
  useEffect(() => {
    if (!userId || !networkSpeedOn) return;
    return startSpeedMonitor(() => undefined);
  }, [userId, networkSpeedOn]);

  useEffect(() => {
    if (!userId) return;

    // Hesap değişti: önceki hesabın bağlantı örnekleri yeni hesaba yazılmaz.
    resetLatencySamples();

    // Günlük görev ve cihaz kaydı ilk ekranı bekletmesin; presence hemen güncellenir.
    const deferred = setTimeout(() => {
      recordDailyActivity().catch(() => undefined);
      registerDevice().catch(() => undefined);
    }, 1500);

    let timer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    const touch = () => {
      if (disposed) return;
      touchPresence().catch(() => undefined);
    };

    const start = () => {
      if (disposed || timer) return;
      touch();
      timer = setInterval(touch, HEARTBEAT_MS);
    };

    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    };

    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        start();
      } else {
        stop();
        markPresenceOffline().catch(() => undefined);
      }
    });

    return () => {
      disposed = true;
      clearTimeout(deferred);
      stop();
      subscription.remove();
      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (data.session?.user?.id === userId) {
            return markPresenceOffline();
          }
          return undefined;
        })
        .catch(() => undefined);
    };
  }, [userId]);

  return null;
}
