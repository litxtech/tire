import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { useI18n } from '@/i18n';
import type { PrivatePhoto } from '../types';
import { PRIVATE_BADGE_GRADIENT, PRIVATE_GOLD_INK, PRIVATE_GOLD_PILL, PRIVATE_PINK } from '../tokens';

interface PrivatePhotoCardProps {
  photo: PrivatePhoto;
  width: number;
  onPress: (photo: PrivatePhoto) => void;
  onMore?: (photo: PrivatePhoto) => void;
  /**
   * Yalnızca feed.moderate yetkili yöneticiye verilir. Düğme ve "GİZLİ" işareti
   * bu prop verilmediği sürece hiçbir kullanıcıya görünmez.
   */
  onModerate?: (photo: PrivatePhoto) => void;
}

/**
 * Keşfet kartındaki hafif buzlanma. Önizleme tamamen okunur kalırsa kimse
 * ödeme yapmaz; tamamen silinirse kart albenisini kaybeder. Bu değer silueti
 * ve renkleri bırakır, yüzü ve detayı okunmaz kılar. Diğer özel fotoğraf
 * yüzeyleri (koleksiyon 18, satışlar 12, detay zemini 30) kendi değerinde kalır.
 */
const PRIVATE_CARD_BLUR = 10;

/**
 * Özel fotoğraf kartı. Görünen görsel yalnızca sunucudan gelen düşük
 * çözünürlüklü önizlemedir; orijinal hiçbir zaman istemciye inmez. Kart
 * Keşfet ızgarasındaki pin kartlarıyla aynı geometriyi ve tipografiyi kullanır.
 */
export const PrivatePhotoCard = memo(function PrivatePhotoCard({
  photo,
  width,
  onPress,
  onMore,
  onModerate,
}: PrivatePhotoCardProps) {
  const { t } = useI18n();
  const height = Math.round(width * 1.25);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('privatePhotos.card.title')} · @${photo.seller.username}`}
      onPress={() => onPress(photo)}
      style={({ pressed }) => ({
        width,
        height,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#2A0F1E',
        opacity: pressed ? 0.9 : 1,
      })}
    >
      {photo.previewUrl ? (
        <Image
          source={{ uri: photo.previewUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={PRIVATE_CARD_BLUR}
          transition={180}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#3A1528' }]} />
      )}
      <LinearGradient
        colors={['rgba(40,10,26,0.0)', 'rgba(24,6,16,0.0)', 'rgba(10,4,8,0.55)']}
        locations={[0, 0.65, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={styles.topRow}>
        <View style={styles.iconBadge}>
          <Ionicons name="image-outline" size={12} color="rgba(255,255,255,0.92)" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onModerate && photo.feedHidden ? (
            <View style={styles.hiddenBadge}>
              <Ionicons name="eye-off" size={11} color="#FFFFFF" />
              <AppText style={styles.exclusiveText}>{t('privatePhotos.admin.hiddenBadge')}</AppText>
            </View>
          ) : null}
          <LinearGradient
            colors={PRIVATE_BADGE_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.exclusiveBadge}
          >
            <MaterialCommunityIcons name="crown" size={11} color="#FFFFFF" />
            <AppText style={styles.exclusiveText} numberOfLines={1}>
              {t('privatePhotos.badge.exclusive')}
            </AppText>
          </LinearGradient>
        </View>
      </View>

      <View style={styles.center}>
        <View style={styles.lockCircle}>
          <Ionicons name="lock-closed" size={22} color="#FFFFFF" />
        </View>
        <AppText style={styles.title}>{t('privatePhotos.card.title')}</AppText>
        <AppText style={styles.subtitle} numberOfLines={1}>
          {t('privatePhotos.card.subtitle')}
        </AppText>
        <View style={styles.pricePill}>
          <LinearGradient
            colors={PRIVATE_GOLD_PILL}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <Ionicons name="logo-bitcoin" size={10} color={PRIVATE_GOLD_INK} />
          <AppText style={styles.priceText}>{photo.priceCoins}</AppText>
        </View>
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.avatarRing}>
          <Avatar
            uri={photo.seller.avatarUrl}
            name={photo.seller.username}
            size={22}
            userId={photo.seller.id}
          />
        </View>
        <AppText style={styles.nameText} numberOfLines={1}>
          @{photo.seller.username}
        </AppText>
        {photo.seller.verified ? (
          <VerifiedBadge size={12} gender={photo.seller.gender ?? photo.seller.identityGender} />
        ) : null}
        <View style={{ flex: 1 }} />
        {onModerate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              photo.feedHidden
                ? t('privatePhotos.admin.showInFeed')
                : t('privatePhotos.admin.hideFromFeed')
            }
            hitSlop={10}
            onPress={() => onModerate(photo)}
            style={styles.moderateButton}
          >
            <Ionicons name={photo.feedHidden ? 'eye-off' : 'eye'} size={14} color="#FFFFFF" />
          </Pressable>
        ) : null}
        {onMore ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('privatePhotos.actions.more')}
            hitSlop={10}
            onPress={() => onMore(photo)}
            style={styles.moreButton}
          >
            <Ionicons name="ellipsis-horizontal" size={15} color="rgba(255,255,255,0.92)" />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  topRow: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  iconBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,8,12,0.42)',
  },
  exclusiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 999,
    shadowColor: PRIVATE_PINK,
    shadowOpacity: 0.45,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  exclusiveText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  hiddenBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(15,8,12,0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
  },
  moderateButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,8,12,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
  },
  center: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 24,
  },
  lockCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
  subtitle: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 9.5,
    fontWeight: '600',
  },
  pricePill: {
    marginTop: 4,
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    overflow: 'hidden',
    shadowColor: '#FFB300',
    shadowOpacity: 0.55,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  priceText: {
    color: PRIVATE_GOLD_INK,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  bottomRow: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  avatarRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  moreButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
