import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useIncomingUrl } from '@/features/auth/useIncomingUrl';
import {
  captureFromUrl,
  captureInstallReferrer,
  readAcquisition,
  reportAcquisition,
} from '@/features/attribution/capture';
import { attestPlayIntegrity } from '@/features/deviceIntegrity/attest';
import { reportSignupDevice } from '@/features/deviceIntegrity/signupDevice';
import { bindPendingAgencyCode } from '@/features/agency/bindReferral';
import { parseReferralLink } from './deepLink';
import {
  applyPendingInvite,
  captureClipboardInvite,
  loadPendingInvite,
  savePendingInvite,
  syncStoreInviteFromAcquisition,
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
    // Cihaz beyanı (Android/Play Integrity): ödül RPC'lerinin okuyacağı satırı
    // Worker yazar. Ateş-et-unut; başarısızlık hiçbir akışı durdurmaz.
    void attestPlayIntegrity();
    // Kayıt/giriş cihaz imzası: admin panelindeki "sorunlu hesaplar" bu satırı
    // okur. Aynı hesap için 6 saatte bir yeniden denenir.
    void reportSignupDevice(user.id);
    void (async () => {
      // Referrer kayıt sonrası gelse de ölçüme girer: sunucu bu kolonda
      // son yazanı korur, ilk temas alanlarını ezmez. Önce okunur ki mağaza
      // bağlantısından gelen ajans kodu aynı turda bağlanabilsin.
      await captureInstallReferrer();
      // Play kurulum referrer'ı davet kodu taşıyorsa (davet açılış sayfasından
      // mağazaya yönlenen davetli) bekleyen davete eklenir; bağlantıdan gelen
      // davet varsa o korunur.
      await syncStoreInviteFromAcquisition();
      // Bekleyen kişisel davet önce uygulanır; kod bir ajans koduysa
      // applyPendingInvite onu ajans atfına yönlendirir. Ardından ajans
      // bağlantısıyla gelen kodun atfı tamamlanır (oturum yeni açıldığı için
      // soğuma süresi yok sayılır; soğuk açılışta kod oturumdan önce işlendiyse
      // user henüz yokken saklanmış kod yine uygulanır).
      await applyPendingInvite({ force: true });
      await bindPendingAgencyCode({ force: true });
      await reportAcquisition(user.id);
    })();
  }, [loading, user]);

  // Kurulum referrer'ı kayıttan ÖNCE okunur: e-posta kaydında auth metadata
  // tetikleyicisi devreye giriyor ve o an depolanan snapshot kullanılır.
  // Fonksiyon Android dışı platformlarda anında null döner, tekrar denemez.
  useEffect(() => {
    void (async () => {
      await captureInstallReferrer();
      await syncStoreInviteFromAcquisition();
    })();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !user) return;
      void (async () => {
        await syncStoreInviteFromAcquisition();
        await applyPendingInvite();
        await bindPendingAgencyCode();
      })();
    });
    return () => subscription.remove();
  }, [user]);

  return null;
}
