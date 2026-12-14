import { useFocusEffect } from 'expo-router';
import {
  allowScreenCaptureAsync,
  isAvailableAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { useCallback, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { isLiveCallOnIOS, subscribeCaptureGate } from './captureGate';

const RETRY_DELAY_MS = 300;
const MAX_ATTEMPTS = 4;

export function useScreenProtection(key: string, enabled = true) {
  const callLiveOnIOS = useSyncExternalStore(
    subscribeCaptureGate,
    isLiveCallOnIOS,
    isLiveCallOnIOS
  );

  // iOS'ta SecureWindowCanvas, pencere layer'ını güvenli canvas'a taşır ve native
  // video yüzeylerini karartır; canlı görüşme boyunca kilit askıya alınır.
  // Kapı değişince efekt yeniden çalışır: kilit açılır/kapanır.
  const effective = enabled && !(callLiveOnIOS && Platform.OS === 'ios');

  useFocusEffect(
    useCallback(() => {
      if (!effective) return;
      let active = true;
      let attempts = 0;
      let retryTimer: ReturnType<typeof setTimeout> | null = null;

      const lock = async () => {
        attempts += 1;
        try {
          const available = await isAvailableAsync();
          if (!available || !active) return;
          await preventScreenCaptureAsync(key);
          if (!active) await allowScreenCaptureAsync(key);
        } catch {
          if (!active || attempts >= MAX_ATTEMPTS) return;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (active) void lock();
          }, RETRY_DELAY_MS);
        }
      };

      void lock();

      return () => {
        active = false;
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        void allowScreenCaptureAsync(key).catch(() => undefined);
      };
    }, [effective, key])
  );
}
