import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { colors } from '@/constants/theme';
import { useAppLaunch } from '@/features/appLaunch';
import { APP_LAUNCH_OPTIONS } from '@/features/appLaunch/catalog';
import { launchUpdateRequired } from './config';
import { UpdateGateView } from './UpdateGate';

/**
 * Soğuk açılış güncelleme katmanı.
 *
 * Yönetici panelinden seçilen işletim sistemine "güncelleme ekranı" burada
 * gösterilir. Davranış sözleşmesi:
 *  - Süreç başına yalnızca BİR kez, açılışta değerlendirilir. Uygulama arka
 *    plandan öne gelince veya yönetici ayarı sonradan değişince ekran açılmaz;
 *    kullanıcı uygulamayı tamamen kapatıp yeniden açtığında görür.
 *  - Yalnızca açılış hedefleri ve giriş ekranlarındayken gösterilir. Sohbet,
 *    arama, canlı yayın, hikâye gibi bir içeriğe derin bağlantıyla girildiyse
 *    o açılışta kesinlikle gösterilmez; görüşme sırasında kesinti olmaz.
 *  - Önbellekteki ayar zaten eski sürümü işaret ediyorsa beklemeden açılır.
 *    Önbellek bayatsa, soğuk açılıştaki ilk sunucu senkronu kısa bir pencere
 *    içinde ve hâlâ açılış ekranındayken tamamlanırsa açılır.
 *  - "Şimdi değil" veya donanım geri tuşu katmanı bu açılış için kapatır.
 */
const STARTUP_PATHS = new Set<string>([
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/complete-profile',
  '/auth/callback',
  ...APP_LAUNCH_OPTIONS.map((option) => option.route),
]);

/** Taze sunucu yanıtının açılış ekranında yakalanması için tanınan kısa pencere. */
const FRESH_SYNC_WINDOW_MS = 8000;

export function LaunchUpdateGate() {
  const { ready, synced, gate } = useAppLaunch();
  const pathname = usePathname();
  const [phase, setPhase] = useState<'idle' | 'shown' | 'done'>('idle');
  const mountedAtRef = useRef<number | null>(null);
  const required = launchUpdateRequired(gate);

  useEffect(() => {
    mountedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (phase !== 'idle' || !ready) return;

    if (!required) {
      // Önbellek temiz; taze yanıt da gelene kadar bekle. Taze yanıt temizse
      // bu açılış için karar kesinleşir ve bir daha değerlendirilmez.
      if (synced) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- açılış kararı dış veriden (senkron) türetilir
        setPhase('done');
      }
      return;
    }

    // Bayat önbellek yüzünden eski sürüm sanılıyor olabilir; taze senkron
    // gelmeden ve kullanıcı bir içerik ekranına geçmeden göster. Açılıştan
    // sonraki kısa pencere kaçtıysa (geç gelen taze yanıt) bu açılışı atla.
    const elapsed = Date.now() - (mountedAtRef.current ?? Date.now());
    if (elapsed > FRESH_SYNC_WINDOW_MS || !STARTUP_PATHS.has(pathname)) {
      setPhase('done');
      return;
    }
    setPhase('shown');
  }, [phase, ready, synced, required, pathname]);

  // Taze ayar güncelleme ekranını kapattıysa (yönetici iptal etti) ya da
  // uygulama içerik rotasına geçtiyse (ör. gelen arama) katmanı kaldır.
  useEffect(() => {
    if (phase === 'shown' && ((synced && !required) || !STARTUP_PATHS.has(pathname))) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- yönetici iptali veya içerik rotasına geçiş katmanı kaldırır
      setPhase('done');
    }
  }, [phase, synced, required, pathname]);

  // Android donanım geri tuşu açık katmanı "Şimdi değil" gibi kapatır.
  useEffect(() => {
    if (phase !== 'shown') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setPhase('done');
      return true;
    });
    return () => subscription.remove();
  }, [phase]);

  if (phase !== 'shown') return null;

  return (
    <View style={styles.overlay}>
      <UpdateGateView reason="launch" onLater={() => setPhase('done')} />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10000,
    elevation: 100,
    backgroundColor: colors.background,
  },
});
