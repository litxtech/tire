import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import {
  activityHeartbeat,
  normalizeRoute,
  recordPageView,
  reportClientInfo,
  resetActivityTracker,
  startActivitySession,
  syncActivity,
} from './tracker';

const HEARTBEAT_MS = 45_000;

/**
 * Oturum açıkken uygulama ziyaretçi oturumunu yönetir: giriş/çıkış
 * bildirimleri Worker'da üretilir, ekran ve süre bilgisi admin panelinde görünür.
 */
export function ActivityTracker() {
  const { user } = useAuth();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const userId = user?.id ?? null;

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!userId) {
      resetActivityTracker();
      return;
    }
    void reportClientInfo();
    void startActivitySession(normalizeRoute(pathRef.current));
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void activityHeartbeat(normalizeRoute(pathRef.current));
    }, HEARTBEAT_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void activityHeartbeat(normalizeRoute(pathRef.current));
      } else {
        void syncActivity(true);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    recordPageView(pathname);
  }, [pathname, userId]);

  return null;
}
