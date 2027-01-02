import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { MessageAttachment } from '../types';

interface ViewOnceMediaCardProps {
  attachment: MessageAttachment;
  isOwn: boolean;
  /** Alıcı tarafında, henüz açılmamış eki açma isteği. */
  onOpen?: (attachment: MessageAttachment) => void;
}

/**
 * Telegram tarzı tek kullanımlık (view once) fotoğraf/video kartı.
 *
 * İçerik URL'si sunucudan hiç gelmez; kartta yalnızca 24 px'lik güvenli,
 * bulanık bir JPEG önizleme gösterilir. Böylece hem gönderen hem alıcı medyayı
 * açmadan önce bulanık bir kare görür, ayrıntı seçilemez. Alıcı bir kez
 * açtığında tam ekran görüntüleyici açılır; kapatınca ek iki taraftan da
 * silinir. Önizleme üretilememiş eski kayıtlarda simgeli kart görünür.
 */
export function ViewOnceMediaCard({ attachment, isOwn, onOpen }: ViewOnceMediaCardProps) {
  const { t } = useI18n();
  const viewed = Boolean(attachment.viewed);
  const canOpen = !isOwn && !viewed && Boolean(onOpen);
  const isVideo = attachment.kind === 'video';
  const preview = attachment.preview ?? null;
  const title = isVideo ? t('messages.viewOnceVideo') : t('messages.viewOncePhoto');
  const subtitle = viewed
    ? isOwn
      ? t('messages.viewOnceOpened')
      : t('messages.viewOnceOpenedByYou')
    : isOwn
      ? t('messages.viewOnceSent')
      : t('messages.viewOnceTapToView');

  const cardStyle = ({ pressed }: { pressed: boolean }) => [
    styles.card,
    viewed ? styles.cardViewed : null,
    { opacity: pressed ? 0.86 : 1 },
  ];

  if (preview) {
    return (
      <Pressable
        accessibilityRole={canOpen ? 'button' : undefined}
        accessibilityLabel={`${title}. ${subtitle}`}
        disabled={!canOpen}
        onPress={() => onOpen?.(attachment)}
        style={cardStyle}
      >
        <View style={styles.previewBox}>
          <Image
            source={{ uri: preview }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={26}
            transition={120}
          />
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, viewed ? styles.scrimViewed : styles.scrim]}
          />

          <View style={styles.previewTopRow}>
            <View style={styles.badgeRing}>
              <View style={[styles.badgeDot, viewed ? styles.badgeDotViewed : null]}>
                {viewed ? (
                  <Ionicons
                    name={isOwn ? 'checkmark-done' : 'eye-off-outline'}
                    size={13}
                    color={colors.muted}
                  />
                ) : (
                  <AppText
                    variant="body"
                    color={colors.onPrimary}
                    style={styles.oneText}
                  >
                    1
                  </AppText>
                )}
              </View>
              {!viewed ? (
                <View style={styles.badgeGlyph}>
                  <Ionicons name={isVideo ? 'videocam' : 'image'} size={9} color={colors.accent} />
                </View>
              ) : null}
            </View>

            {canOpen ? (
              <View style={styles.openCircle}>
                <Ionicons
                  name={isVideo ? 'play' : 'eye-outline'}
                  size={17}
                  color={colors.onPrimary}
                  style={isVideo ? { marginLeft: 2 } : undefined}
                />
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.textBlock}>
          <AppText
            variant="caption"
            color={viewed ? colors.textSecondary : colors.text}
            style={styles.title}
            numberOfLines={1}
          >
            {title}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
            {subtitle}
          </AppText>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole={canOpen ? 'button' : undefined}
      accessibilityLabel={`${title}. ${subtitle}`}
      disabled={!canOpen}
      onPress={() => onOpen?.(attachment)}
      style={({ pressed }) => [
        styles.fallbackCard,
        viewed ? styles.cardViewed : null,
        { opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={styles.fallbackBadgeWrap}>
        <View
          style={[
            styles.badgeRing,
            viewed ? styles.badgeRingViewed : styles.badgeRingAccent,
          ]}
        >
          <View style={[styles.badgeDot, viewed ? styles.badgeDotViewed : null]}>
            {viewed ? (
              <Ionicons
                name={isOwn ? 'checkmark-done' : 'eye-off-outline'}
                size={17}
                color={colors.muted}
              />
            ) : (
              <AppText
                variant="body"
                color={colors.onPrimary}
                style={styles.oneTextLarge}
              >
                1
              </AppText>
            )}
          </View>
        </View>
        {!viewed ? (
          <View style={styles.badgeGlyph}>
            <Ionicons name={isVideo ? 'videocam' : 'image'} size={10} color={colors.accent} />
          </View>
        ) : null}
      </View>

      <View style={styles.fallbackText}>
        <AppText
          variant="caption"
          color={viewed ? colors.textSecondary : colors.text}
          style={styles.title}
          numberOfLines={1}
        >
          {title}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
          {subtitle}
        </AppText>
      </View>

      {canOpen ? (
        <View style={styles.openCircleSmall}>
          <Ionicons
            name={isVideo ? 'play' : 'eye-outline'}
            size={17}
            color={colors.onPrimary}
            style={isVideo ? { marginLeft: 2 } : undefined}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 216,
    maxWidth: '100%',
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
    overflow: 'hidden',
  },
  cardViewed: {
    borderStyle: 'solid',
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  previewBox: {
    width: '100%',
    height: 132,
    backgroundColor: colors.surfaceStrong,
  },
  scrim: {
    backgroundColor: 'rgba(10,10,14,0.34)',
  },
  scrimViewed: {
    backgroundColor: 'rgba(10,10,14,0.58)',
  },
  previewTopRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  textBlock: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 1,
  },
  title: { fontWeight: '800' },
  oneText: { fontWeight: '900', fontSize: 16, lineHeight: 18 },
  oneTextLarge: { fontWeight: '900', fontSize: 18, lineHeight: 20 },
  badgeRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.82)',
    backgroundColor: 'rgba(10,10,14,0.28)',
  },
  badgeRingAccent: {
    borderColor: colors.accent,
    backgroundColor: 'transparent',
  },
  badgeRingViewed: {
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceStrong,
  },
  badgeDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  badgeDotViewed: {
    backgroundColor: 'transparent',
  },
  badgeGlyph: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.accent,
  },
  openCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.42)',
  },
  openCircleSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  fallbackCard: {
    width: 216,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  fallbackBadgeWrap: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: { flex: 1, minWidth: 0, gap: 1 },
});
