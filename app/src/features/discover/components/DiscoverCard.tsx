import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { DiscoverUser } from '@/features/discover/types';
import { fetchProfileAge } from '@/features/profile/preview';
import { useI18n } from '@/i18n';

// Alt okunabilirlik için koyu perde biraz yumuşatıldı; görselin üstüne ince
// bir ışık katmanı eklenerek kart fotoğrafları daha canlı durur.
const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)'] as const;
const SHEEN_COLORS = [
  'rgba(255,255,255,0.13)',
  'rgba(255,255,255,0.04)',
  'rgba(255,255,255,0)',
] as const;

const NAME_ROW_GAP = 5;
/** Kart görsel oranı 3:4; dikey fotoğraflar aşırı büyütülmeden kartı doldurur. */
export const DISCOVER_CARD_ASPECT = 3 / 4;

interface DiscoverCardProps {
  user: DiscoverUser;
  onPress: () => void;
  onCall: () => void;
  onReport: () => void;
  /** Yönetici yetkili hesaplarda kart üzerinden moderasyon menüsünü açar. */
  onAdmin?: () => void;
  /** Seçim önizlemesi gibi etkileşimsiz kullanımlarda şikâyet düğmesini gizler. */
  preview?: boolean;
}

export const DiscoverCard = memo(function DiscoverCard({
  user,
  onPress,
  onCall,
  onReport,
  onAdmin,
  preview = false,
}: DiscoverCardProps) {
  const callEnabled = useFeature('discover.card_call');
  const reportEnabled = useFeature('discover.card_report');
  const adminCardOn = useFeature('discover.card_admin');
  const { t, language } = useI18n();
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  // Referans kartta isim yaşla birlikte ("Rojita, 25") görünür; yaş payload'da
  // olmadığı için önbellekli get_profile_age RPC'sinden gelir.
  const [age, setAge] = useState<number | null>(null);
  const country = getCountry(user.countryCode);
  const displayName = user.firstName?.trim() || `@${user.username}`;
  const avatarUri =
    user.avatarUrl && failedAvatarUrl !== user.avatarUrl ? user.avatarUrl : null;
  const coverUri = user.coverUrl && failedCoverUrl !== user.coverUrl ? user.coverUrl : null;
  const mainUri = coverUri ?? avatarUri;

  useEffect(() => {
    let active = true;
    fetchProfileAge(user.id)
      .then((value) => {
        if (active) setAge(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user.id]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`@${user.username}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.94 } : null]}
    >
      <View style={styles.media}>
        {mainUri ? (
          <Image
            source={{ uri: mainUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            onError={() => {
              if (coverUri) setFailedCoverUrl(coverUri);
              else if (avatarUri) setFailedAvatarUrl(avatarUri);
            }}
          />
        ) : null}

        <LinearGradient
          colors={SHEEN_COLORS}
          locations={[0, 0.42, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.45, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={[0.32, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        {user.inCall || user.isOnline ? (
          <View style={styles.statusPill}>
            {user.inCall ? (
              <PulseDot size={6} color={colors.danger} />
            ) : (
              <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
            )}
            <AppText variant="small" style={styles.statusText}>
              {user.inCall ? t('discover.inCall') : t('discover.online')}
            </AppText>
          </View>
        ) : null}

        {preview ? null : (
          <View style={styles.topRightActions}>
            {onAdmin && adminCardOn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yönetici moderasyonu"
                hitSlop={6}
                onPress={(event) => {
                  event.stopPropagation();
                  onAdmin();
                }}
                style={({ pressed }) => [styles.adminButton, pressed ? { opacity: 0.75 } : null]}
              >
                <Ionicons name="shield-half-outline" size={14} color="#FFD34D" />
              </Pressable>
            ) : null}
            {reportEnabled ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('safety.reportAction')}
                hitSlop={6}
                onPress={(event) => {
                  event.stopPropagation();
                  onReport();
                }}
                style={({ pressed }) => [styles.reportButton, pressed ? { opacity: 0.75 } : null]}
              >
                <Ionicons name="ellipsis-horizontal" size={15} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        )}

        <View style={styles.overlay}>
          <View style={styles.bottomRow}>
            <View style={styles.infoColumn}>
              <View style={styles.nameRow}>
                <AppText variant="body" numberOfLines={1} style={styles.nameText}>
                  {age === null ? displayName : `${displayName}, ${age}`}
                </AppText>
                {user.identityVerified ? (
                  <VerifiedBadge size={13} gender={user.identityGender} />
                ) : null}
              </View>
              <View style={styles.countryRow}>
                {country ? (
                  <AppText style={styles.flag}>{flagEmoji(country.code)}</AppText>
                ) : (
                  <Ionicons name="earth-outline" size={12} color="rgba(255,255,255,0.82)" />
                )}
                <AppText
                  variant="small"
                  color="rgba(255,255,255,0.92)"
                  numberOfLines={1}
                  style={styles.countryText}
                >
                  {country ? countryName(country, language) : '—'}
                </AppText>
              </View>
            </View>
            {callEnabled ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('discover.call')}
                hitSlop={6}
                onPress={(event) => {
                  event.stopPropagation();
                  onCall();
                }}
                style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.8 } : null]}
              >
                <Ionicons name="videocam" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      flex: 1,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    media: {
      width: '100%',
      aspectRatio: DISCOVER_CARD_ASPECT,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    scrim: {
      position: 'absolute',
      start: 0,
      end: 0,
      bottom: 0,
      height: '56%',
    },
    statusPill: {
      position: 'absolute',
      top: spacing.sm,
      start: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusText: {
      color: '#FFFFFF',
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '600',
    },
    topRightActions: {
      position: 'absolute',
      top: spacing.sm,
      end: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    reportButton: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    adminButton: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.58)',
      borderWidth: 1,
      borderColor: 'rgba(255,211,77,0.75)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    overlay: {
      position: 'absolute',
      start: 10,
      end: 10,
      bottom: 10,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    infoColumn: {
      flex: 1,
      flexShrink: 1,
      gap: 1,
      paddingEnd: 2,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: NAME_ROW_GAP,
    },
    nameText: {
      flexShrink: 1,
      color: '#FFFFFF',
      fontSize: 15.5,
      lineHeight: 19,
      fontWeight: '700',
      textShadowColor: 'rgba(0,0,0,0.55)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    countryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    flag: {
      fontSize: 12,
      lineHeight: 15,
    },
    countryText: {
      flexShrink: 1,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '600',
    },
    callButton: {
      flexShrink: 0,
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.85)',
      shadowColor: '#000000',
      shadowOpacity: 0.3,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
  })
);
