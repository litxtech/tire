import { Ionicons } from '@expo/vector-icons';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { radius, spacing } from '@/constants/theme';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { adminGetPrivatePhoto, loadAdminPrivatePhotoUri } from './privatePhotos';
import { useAdminQuery } from './hooks';

/**
 * Keşfet ızgarasındaki özel fotoğraf kartını yönetici için açan salt okunur
 * önizleme. Yönetici panelindeki inceleme ekranıyla aynı iki sunucu ucunu
 * kullanır: önce admin_get_private_photo (denetim kaydını buraya yazar, ilana
 * dokunmaz), sonra orijinal medya Worker'ının /admin/private-photo ucu
 * üzerinden akıtılır. İndirme veya paylaşım seçeneği yoktur ve ekran
 * koruması bu önizleme için de devreye girer.
 */

/** Denetim kaydı önce açılır; orijinal yalnızca arşivde varsa gelir. */
async function reviewOriginalUri(photoId: string): Promise<string> {
  const detail = await adminGetPrivatePhoto(photoId);
  if (!detail.has_original) {
    throw new Error('Özel arşivde bu ilana ait orijinal dosya yok.');
  }
  return loadAdminPrivatePhotoUri(photoId);
}

export function AdminPrivatePhotoPeek({
  photoId,
  onClose,
}: {
  photoId: string | null;
  onClose: () => void;
}) {
  const load = useCallback(() => reviewOriginalUri(photoId ?? ''), [photoId]);
  const query = useAdminQuery<string>(load, Boolean(photoId));

  // Aynı yüzey ve varlık türü kullanılır; yöneticinin denemesi de raporlanır.
  useScreenProtection(`discover:private-photo:${photoId ?? 'none'}`, Boolean(photoId), {
    surface: 'private_photo_viewer',
    entityType: 'private_photo',
    entityId: photoId,
  });

  if (!photoId) return null;

  if (query.data) {
    return <FullscreenImageModal inline visible uri={query.data} onClose={onClose} />;
  }

  const busy = query.loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Kapat"
      onPress={onClose}
      style={styles.veil}
    >
      <View style={styles.sheet} pointerEvents="none">
        {busy ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons name="lock-closed-outline" size={26} color="#FFFFFF" />
        )}
        <AppText variant="caption" color="#FFFFFF" style={{ textAlign: 'center' }}>
          {busy ? 'Orijinal içerik yükleniyor…' : (query.error ?? 'Orijinal içerik açılamadı.')}
        </AppText>
        <View style={styles.closeChip}>
          <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
            Kapat
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  veil: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(8,6,10,0.82)',
    // Keşfet ızgarasının ve yüzen öğelerin üstünde kalır.
    zIndex: 900,
    elevation: 900,
  },
  sheet: {
    maxWidth: 320,
    gap: spacing.sm,
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(28,20,26,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  closeChip: {
    marginTop: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
});
