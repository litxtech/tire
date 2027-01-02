import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Linking, StyleSheet, View } from 'react-native';
import { useRouter, useSegments, type Href } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useCommissionIntroOverlayActive } from '@/features/guide/CommissionIntroGate';
import { AnnouncementCards } from './AnnouncementCards';
import { useAnnouncements } from './store';
import { isSafeAnnouncementLink } from './types';

/**
 * Aynı duyuru sürümü bu oturumda bir kez otomatik açılır; kapatıldıktan sonra
 * sunucu kaydı da onu bir daha göndermez. Yönetici içeriği güncelleyip yeniden
 * yayınlarsa sürüm değişir ve duyuru bir kez daha görünebilir.
 */
const shownInSession = new Set<string>();
const SHOW_DELAY_MS = 1500;

/** Görüşme, yayın, hikâye, ajans ve yönetici ekranlarında duyuru araya girmez. */
const BLOCKED_SEGMENTS = new Set(['(auth)', 'call', 'live', 'story', 'agency', 'admin']);

interface OpenedAnnouncement {
  userId: string;
  announcementId: string;
  revision: number;
}

/**
 * Yöneticinin mobil panelden hazırladığı tam ekran açılır duyuruları gösterir.
 * Komisyon tanıtım kartlarıyla aynı tasarımı kullanır; tanıtım kartları
 * açıkken beklemesi için onların kaplama durumunu dinler.
 *
 * Kullanıcı kartı hangi yolla kapatırsa kapatsın (X, donanım geri tuşu, son
 * karttaki "Anladım" ya da bağlantı düğmesi) duyuru yerel olarak hemen
 * kapatılır ve sunucuya bildirilir; aynı sürüm bir daha gösterilmez.
 */
export function AnnouncementGate() {
  const { user, onboardingCompleted } = useAuth();
  const segments = useSegments() as string[];
  const { items, synced, dismiss } = useAnnouncements();
  const guideOverlayActive = useCommissionIntroOverlayActive();
  const router = useRouter();
  const [opened, setOpened] = useState<OpenedAnnouncement | null>(null);

  const userId = user?.id ?? null;
  const topSegment = segments[0] ?? '';
  const candidate = items.length > 0 ? items[0] : null;
  const candidateId = candidate?.id ?? null;
  const candidateRevision = candidate?.revision ?? null;
  const candidateKey =
    userId && candidateId !== null && candidateRevision !== null
      ? `${userId}:${candidateId}:${candidateRevision}`
      : null;

  const eligible =
    Boolean(userId) &&
    onboardingCompleted === true &&
    !BLOCKED_SEGMENTS.has(topSegment) &&
    synced &&
    candidateId !== null &&
    candidateRevision !== null &&
    !guideOverlayActive &&
    candidateKey !== null &&
    !shownInSession.has(candidateKey);

  useEffect(() => {
    if (!eligible || !userId || !candidateId || candidateRevision === null || !candidateKey) {
      return;
    }
    const timer = setTimeout(() => {
      shownInSession.add(candidateKey);
      setOpened({ userId, announcementId: candidateId, revision: candidateRevision });
    }, SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [eligible, userId, candidateId, candidateRevision, candidateKey]);

  // Görünürlük türetilir: duyuru listeden çıkar, sürümü değişir ya da oturum
  // kapanırsa kaplama kendiliğinden kapanır; ek durum güncellemesi gerekmez.
  const activeAnnouncement =
    opened !== null && opened.userId === userId
      ? items.find(
          (item) => item.id === opened.announcementId && item.revision === opened.revision
        ) ?? null
      : null;

  const handleClose = useCallback(() => {
    const current = opened;
    setOpened(null);
    if (current) void dismiss(current.announcementId, current.revision);
  }, [dismiss, opened]);

  useEffect(() => {
    if (!activeAnnouncement) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => subscription.remove();
  }, [activeAnnouncement, handleClose]);

  const handleLink = useCallback(
    (url: string) => {
      const current = opened;
      setOpened(null);
      if (current) void dismiss(current.announcementId, current.revision);
      if (!isSafeAnnouncementLink(url)) return;
      if (url.startsWith('https://')) {
        void Linking.openURL(url).catch(() => undefined);
      } else {
        router.push(url as Href);
      }
    },
    [dismiss, opened, router]
  );

  if (!activeAnnouncement) return null;

  return (
    <View style={styles.overlay}>
      <AnnouncementCards
        eyebrow={activeAnnouncement.eyebrow}
        cards={activeAnnouncement.cards}
        onClose={handleClose}
        onComplete={handleClose}
        onLink={handleLink}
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
    zIndex: 940,
    elevation: 26,
    backgroundColor: '#0B0C12',
  },
});
