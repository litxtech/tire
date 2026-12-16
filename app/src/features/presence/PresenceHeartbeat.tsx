import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { recordDailyActivity, registerDevice } from '@/features/tasks/api';
import { markPresenceOffline, touchPresence } from './api';

const HEARTBEAT_MS = 60_000;

/** Ön planda 60 sn'de bir presence tazeler; uygulamadan çıkışta anında çevrimdışı yapar. */
export function PresenceHeartbeat() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    // Günlük görev ve cihaz kaydı ilk ekranı bekletmesin; presence hemen güncellenir.
    const deferred = setTimeout(() => {
      recordDailyActivity().catch(() => undefined);
      registerDevice().catch(() => undefined);
    }, 1500);

    let timer: ReturnType<typeof setInterval> | null = null;

    const touch = () => {
      touchPresence().catch(() => undefined);
    };

    const start = () => {
      if (timer) return;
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
      clearTimeout(deferred);
      stop();
      subscription.remove();
      markPresenceOffline().catch(() => undefined);
    };
  }, [user]);

  return null;
}
