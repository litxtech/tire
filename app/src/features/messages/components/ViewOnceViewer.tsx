import { Ionicons } from '@expo/vector-icons';
import {
  addScreenshotListener,
  allowScreenCaptureAsync,
  isAvailableAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { useEffect, useRef } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { VideoPlayerModal } from './VideoPlayerModal';

export interface ViewOnceViewerMedia {
  kind: 'image' | 'video';
  url: string;
}

interface ViewOnceViewerProps {
  media: ViewOnceViewerMedia | null;
  onClose: () => void;
}

/** Kendi ekran koruma anahtarımız; sohbetin korumasından bağımsız yönetilir. */
const CAPTURE_KEY = 'view-once-viewer';
const CAPTURE_RETRY_MS = 300;
const CAPTURE_MAX_ATTEMPTS = 4;

/**
 * Tek kullanımlık (view once) fotoğraf/video görüntüleyicisi.
 *
 * Telegram davranışı: içerik tam ekran açılır, ekran görüntüsü alınmaya
 * çalışıldığında (iOS/Android yakalama bildirimi) görüntüleyici anında kapanır
 * ve URL üst bileşende temizlenir; böylece medya ikinci kez açılamaz.
 *
 * Native Modal kullanılmaz: aynı pencere içinde `absoluteFill` kaplama olarak
 * çizilir ki Android FLAG_SECURE ve iOS güvenli canvas koruması Modal'ın ayrı
 * penceresi yüzünden delinebilsin. Açıkken ekran yakalama geçici olarak
 * engellenir; kapanınca kendi anahtarı bırakılır (sohbetin koruması varsa o
 * ayrı anahtar olarak yürümeye devam eder).
 */
export function ViewOnceViewer({ media, onClose }: ViewOnceViewerProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const active = Boolean(media?.url);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Uygulama arka plana geçince veya uygulama değiştirici açılınca içeriği
  // kapat: sistemin son uygulama önizlemesi kareyi yakalayamasın.
  useEffect(() => {
    if (!active) return undefined;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') closeRef.current();
    });
    return () => subscription.remove();
  }, [active]);

  // Ekran görüntüsü alınmaya çalışılınca görüntüleyiciyi kapat.
  useEffect(() => {
    if (!active || Platform.OS === 'web') return undefined;
    let subscription: { remove: () => void } | null = null;
    try {
      subscription = addScreenshotListener(() => {
        closeRef.current();
      });
    } catch {
      subscription = null;
    }
    return () => {
      try {
        subscription?.remove();
      } catch {
        // abonelik zaten kaldırılmış olabilir
      }
    };
  }, [active]);

  // Android donanım geri tuşu görüntüleyiciyi kapatır; kapanış tüketim
  // akışını tetikler (medya iki taraftan da silinir).
  useEffect(() => {
    if (!active || Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [active]);

  // Görüntüleme sırasında ekran yakalamayı engelle (iOS'ta güvenli canvas,
  // Android'de FLAG_SECURE). İlk çağrı hazırlık sırasında başarısız olabilir;
  // ekran koruma kancasıyla aynı şekilde kısa aralıklarla yeniden denenir.
  useEffect(() => {
    if (!active || Platform.OS === 'web') return undefined;
    let cancelled = false;
    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const lock = async () => {
      attempts += 1;
      try {
        const available = await isAvailableAsync();
        if (!available || cancelled) return;
        await preventScreenCaptureAsync(CAPTURE_KEY);
        if (cancelled) await allowScreenCaptureAsync(CAPTURE_KEY);
      } catch {
        if (cancelled || attempts >= CAPTURE_MAX_ATTEMPTS) return;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (!cancelled) void lock();
        }, CAPTURE_RETRY_MS);
      }
    };

    void lock();
    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      allowScreenCaptureAsync(CAPTURE_KEY).catch(() => undefined);
    };
  }, [active]);

  if (!media?.url) return null;

  const isVideo = media.kind === 'video';
  const title = isVideo ? t('messages.viewOnceVideo') : t('messages.viewOncePhoto');

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="auto">
      {isVideo ? (
        <VideoPlayerModal visible inline url={media.url} onClose={onClose} />
      ) : (
        <FullscreenImageModal visible inline uri={media.url} onClose={onClose} />
      )}

      <View
        pointerEvents="none"
        style={[styles.badgeWrap, { paddingTop: insets.top + spacing.sm }]}
      >
        <View style={styles.badge}>
          <View style={styles.badgeRing}>
            <View style={styles.badgeDot}>
              <AppText
                variant="small"
                color={colors.onPrimary}
                style={{ fontWeight: '900', fontSize: 12, lineHeight: 14 }}
              >
                1
              </AppText>
            </View>
            <View style={styles.badgeGlyph}>
              <Ionicons name={isVideo ? 'videocam' : 'image'} size={8} color={colors.accent} />
            </View>
          </View>
          <View style={{ minWidth: 0, flexShrink: 1 }}>
            <AppText variant="small" color="#fff" style={{ fontWeight: '800' }} numberOfLines={1}>
              {title}
            </AppText>
            <AppText
              variant="small"
              color="rgba(255,255,255,0.72)"
              style={{ fontSize: 10, lineHeight: 12 }}
              numberOfLines={1}
            >
              {t('messages.viewOnceViewerHint')}
            </AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: '#000',
    zIndex: 4000,
    elevation: 4000,
  },
  badgeWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 56,
    zIndex: 4001,
    elevation: 4001,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '100%',
    paddingLeft: 6,
    paddingRight: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  badgeRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.72)',
  },
  badgeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  badgeGlyph: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.accent,
  },
});
