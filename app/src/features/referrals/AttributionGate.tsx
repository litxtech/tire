import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useIncomingUrl } from '@/features/auth/useIncomingUrl';
import { parseReferralLink } from './deepLink';
import {
  applyPendingInvite,
  captureClipboardInvite,
  loadPendingInvite,
  savePendingInvite,
} from './pendingInvite';

/**
 * SIGO INVITE bağlantı yakalayıcı.
 *
 * - Uygulama soğuk/sıcak açılışta gelen davet bağlantısını çözer ve saklar.
 * - Oturum açıldığında bekleyen daveti sunucuda uygular (istemci ödül vermez).
 * - Android'de panodaki `SIGO-INVITE:CODE[:TOKEN]` metnini günde bir kez yedek
 *   yol olarak okur; iOS'ta pano izin istemini tetiklememek için okunmaz.
 * - Uygulama öne geldiğinde başarısız denemeleri soğuma süresinden sonra tekrarlar.
 */
export function AttributionGate() {
  const { user, loading } = useAuth();
  const incomingUrl = useIncomingUrl();
  const lastProcessedUrl = useRef<string | null>(null);
  const attemptedFor = useRef<string | null>(null);
  const clipboardChecked = useRef(false);

  useEffect(() => {
    if (!incomingUrl || incomingUrl === lastProcessedUrl.current) return;
    lastProcessedUrl.current = incomingUrl;
    const parsed = parseReferralLink(incomingUrl);
    if (!parsed) return;
    void savePendingInvite(
      parsed,
      incomingUrl.includes('/sigo/') ? 'link' : 'deeplink'
    );
  }, [incomingUrl]);

  useEffect(() => {
    if (clipboardChecked.current) return;
    clipboardChecked.current = true;
    if (Platform.OS === 'ios') return;
    let active = true;
    void (async () => {
      const pending = await loadPendingInvite();
      if (!active || pending) return;
      await captureClipboardInvite();
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loading || !user) {
      attemptedFor.current = null;
      return;
    }
    if (attemptedFor.current === user.id) return;
    attemptedFor.current = user.id;
    void applyPendingInvite();
  }, [loading, user]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !user) return;
      void applyPendingInvite();
    });
    return () => subscription.remove();
  }, [user]);

  return null;
}
