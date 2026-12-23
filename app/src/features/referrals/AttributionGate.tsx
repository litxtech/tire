import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useIncomingUrl } from '@/features/auth/useIncomingUrl';
import { captureFromUrl, readAcquisition, reportAcquisition } from '@/features/attribution/capture';
import { bindPendingAgencyCode } from '@/features/agency/bindReferral';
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
 * - Ajans bağlantısından (`?ag=`) yakalanan kodu oturum açılınca
 *   `agency_apply_code` ile sunucuya bağlar; bu olmadan komisyon atfı doğmaz.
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
  const seeded = useRef(false);

  useEffect(() => {
    if (!incomingUrl || incomingUrl === lastProcessedUrl.current) return;
    lastProcessedUrl.current = incomingUrl;
    seeded.current = true;
    void (async () => {
      await captureFromUrl(incomingUrl);
      // Oturum zaten açıksa (uygulama içinden gelen bağlantı) beklemeden bağla.
      if (user) await bindPendingAgencyCode({ force: true });
    })();
    const parsed = parseReferralLink(incomingUrl);
    if (!parsed) return;
    void savePendingInvite(
      parsed,
      incomingUrl.includes('/sigo/') ? 'link' : 'deeplink'
    );
  }, [incomingUrl, user]);

  // Bağlantısız (organik) açılışta bile ilk temas zamanı ve platform kaydı olsun.
  // Kısa gecikme, soğuk açılıştaki deep link'in landing_path'i doldurmasına izin verir.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (seeded.current) return;
      seeded.current = true;
      void (async () => {
        const stored = await readAcquisition();
        if (stored.landing_path) return;
        await captureFromUrl(null);
      })();
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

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
    void reportAcquisition(user.id);
    // Ajans bağlantısıyla geldiyse komisyon atfı burada tamamlanır.
    void bindPendingAgencyCode();
  }, [loading, user]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !user) return;
      void applyPendingInvite();
      void bindPendingAgencyCode();
    });
    return () => subscription.remove();
  }, [user]);

  return null;
}
