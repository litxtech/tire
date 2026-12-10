import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { touchPresence } from './api';

const HEARTBEAT_MS = 60_000;

/** Oturum açıkken ve uygulama ön plandayken 60 saniyede bir presence günceller. */
export function PresenceHeartbeat() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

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
      if (state === 'active') start();
      else stop();
    });

    return () => {
      stop();
      subscription.remove();
    };
  }, [user]);

  return null;
}
