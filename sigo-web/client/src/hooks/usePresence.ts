import { useEffect } from 'react';
import { markPresenceOffline, touchPresence } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

const HEARTBEAT_MS = 60_000;

export function usePresence() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return undefined;
    let timer: number | null = null;

    const start = () => {
      if (timer) return;
      void touchPresence().catch(() => undefined);
      timer = window.setInterval(() => {
        void touchPresence().catch(() => undefined);
      }, HEARTBEAT_MS);
    };

    const stop = () => {
      if (!timer) return;
      window.clearInterval(timer);
      timer = null;
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') start();
      else {
        stop();
        void markPresenceOffline().catch(() => undefined);
      }
    };

    const onPageHide = () => {
      stop();
      void markPresenceOffline().catch(() => undefined);
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      void markPresenceOffline().catch(() => undefined);
    };
  }, [user]);
}
