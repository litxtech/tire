import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useSegments } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { CommissionIntroCards } from './CommissionIntroCards';
import { markGuideIntroSeen, usePlatformGuide } from './store';

/**
 * Aynı uygulama oturumunda kartlar bir kez açıldıysa (erken kapatılsa bile)
 * yeniden otomatik açılmaz; sunucudaki okundu kaydı bir sonraki açılışı yönetir.
 */
const shownInSession = new Set<string>();
const SHOW_DELAY_MS = 1200;

/**
 * Tanıtım kartları kaplaması açık mı? Açılır duyuru kapısı bu bayrağı dinler;
 * iki tam ekran kaplama üst üste binmesin diye duyuru kartları tanıtım
 * kartları kapandıktan sonra gösterilir.
 */
let overlayActive = false;
const overlayListeners = new Set<() => void>();

function setOverlayActive(next: boolean): void {
  if (overlayActive === next) return;
  overlayActive = next;
  for (const listener of overlayListeners) listener();
}

function subscribeOverlay(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

function getOverlaySnapshot(): boolean {
  return overlayActive;
}

export function useCommissionIntroOverlayActive(): boolean {
  return useSyncExternalStore(subscribeOverlay, getOverlaySnapshot, getOverlaySnapshot);
}

/** Görüşme, yayın, hikâye, ajans ve yönetici ekranlarında kartlar araya girmez. */
const BLOCKED_SEGMENTS = new Set(['(auth)', 'call', 'live', 'story', 'agency', 'admin']);

/**
 * Platform komisyon tanıtım kartlarını yeni üyelere (ve kartları henüz okumamış
 * herkese) bir kez tam ekran gösterir. Okunduktan sonra bir daha otomatik
 * açılmaz; kullanıcı dilerse Ayarlar > Komisyon Tanıtım Kartları'ndan görür.
 *
 * Native `Modal` yerine kök görünümün üstünde mutlak kaplama kullanılır:
 * hoş geldin hediyesi gibi başka bir modal açıksa iOS'ta ikinci modal
 * sunulamaması sorunu yaşanmaz; hediye kapandığında kartlar hemen görünür.
 */
export function CommissionIntroGate() {
  const { user, onboardingCompleted } = useAuth();
  const segments = useSegments() as string[];
  const { guide, synced } = usePlatformGuide();
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const userId = user?.id ?? null;
  const topSegment = segments[0] ?? '';

  const eligible =
    Boolean(userId) &&
    onboardingCompleted === true &&
    !BLOCKED_SEGMENTS.has(topSegment) &&
    synced &&
    guide !== null &&
    guide.introSeen === false &&
    !shownInSession.has(userId as string);

  useEffect(() => {
    if (!eligible || !userId) return;
    const timer = setTimeout(() => {
      shownInSession.add(userId);
      setOpenedFor(userId);
    }, SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [eligible, userId]);

  // Görünürlük türetilir: oturum kapanır ya da veri tazelenip okundu gelirse
  // kart kendiliğinden kapanır, ek bir durum güncellemesi gerekmez.
  const active =
    openedFor !== null &&
    openedFor === userId &&
    guide !== null &&
    guide.introSeen === false;

  useEffect(() => {
    setOverlayActive(active);
    return () => setOverlayActive(false);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpenedFor(null);
      return true;
    });
    return () => subscription.remove();
  }, [active]);

  const handleClose = useCallback(() => {
    setOpenedFor(null);
  }, []);

  const handleComplete = useCallback(() => {
    setOpenedFor(null);
    void markGuideIntroSeen();
  }, []);

  if (!active || !guide) return null;

  return (
    <View style={styles.overlay}>
      <CommissionIntroCards
        guide={guide}
        mode="intro"
        onClose={handleClose}
        onComplete={handleComplete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 950,
    elevation: 28,
    backgroundColor: '#0B0C12',
  },
});
