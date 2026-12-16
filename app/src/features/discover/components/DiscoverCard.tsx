import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { DiscoverUser } from '@/features/discover/types';
import { useI18n } from '@/i18n';

const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)'] as const;
// Kart üzerindeki fiyat rozeti, başlıktaki coin çiğiyle aynı altın dili konuşur.
const GOLD_PILL = ['#FFF4C7', '#FFD34D', '#F2A400'] as const;
const GOLD_INK = '#3A2200';

const MINI_AVATAR_SIZE = 24;
const NAME_ROW_GAP = 5;
/** Kart görsel oranı 4:5; dikey fotoğraflar aşırı büyütülmeden kartı doldurur. */
export const DISCOVER_CARD_ASPECT = 4 / 5;

function initialsOf(name: string): string {
  const clean = name.trim().replace(/^@+/, '');
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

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

export function DiscoverCard({
  user,
  onPress,
  onCall,
  onReport,
  onAdmin,
  preview = false,
}: DiscoverCardProps) {
  const callEnabled = useFeature('discover.card_call');
  const { t, language } = useI18n();
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const country = getCountry(user.countryCode);
  const displayName = user.firstName?.trim() || `@${user.username}`;
  const avatarUri =
    user.avatarUrl && failedAvatarUrl !== user.avatarUrl ? user.avatarUrl : null;
  const coverUri = user.coverUrl && failedCoverUrl !== user.coverUrl ? user.coverUrl : null;
  const mainUri = coverUri ?? avatarUri;
  const initials = initialsOf(displayName);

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
            transition={150}
            recyclingKey={`${user.id}:${mainUri}`}
            onError={() => {
              if (coverUri) setFailedCoverUrl(coverUri);
              else if (avatarUri) setFailedAvatarUrl(avatarUri);
            }}
          />
        ) : null}

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={[0.22, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        <View style={styles.statusPill}>
          {user.inCall ? (
            <PulseDot size={5} color={colors.warning} />
          ) : (
            <View
              style={[
                styles.statusDot,
                { backgroundColor: user.isOnline ? colors.success : 'rgba(255,255,255,0.55)' },
              ]}
            />
          )}
          <AppText variant="small" style={styles.statusText}>
            {user.inCall
              ? t('discover.inCall')
              : user.isOnline
                ? t('discover.online')
                : t('discover.offline')}
          </AppText>
        </View>

        {preview ? null : (
          <View style={styles.topRightActions}>
            {onAdmin ? (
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
          </View>
        )}

        <View style={styles.overlay}>
          <View style={styles.bottomRow}>
            <View style={styles.infoColumn}>
              <View style={styles.countryRow}>
                {country ? (
                  <View style={styles.flagChip}>
                    <AppText style={styles.flag}>{flagEmoji(country.code)}</AppText>
                  </View>
                ) : (
                  <Ionicons name="earth-outline" size={12} color="rgba(255,255,255,0.82)" />
                )}
                <AppText
                  variant="small"
                  color="rgba(255,255,255,0.92)"
                  numberOfLines={2}
                  style={styles.countryText}
                >
                  {country ? countryName(country, language) : '—'}
                </AppText>
              </View>
            </View>
            <View style={styles.pricePill}>
              <LinearGradient
                colors={GOLD_PILL}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <Ionicons name="logo-bitcoin" size={10} color={GOLD_INK} />
              <AppText style={styles.priceText} numberOfLines={1}>
                {t('discover.priceShort', { price: user.pricePerMinute })}
              </AppText>
            </View>
          </View>
          <View style={styles.nameRow}>
            <View style={styles.miniAvatar}>
              {avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={styles.miniAvatarImage}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={100}
                  recyclingKey={`${user.id}:mini`}
                  onError={() => setFailedAvatarUrl(user.avatarUrl ?? null)}
                />
              ) : (
                <AppText style={styles.miniAvatarInitials} numberOfLines={1}>
                  {initials}
                </AppText>
              )}
            </View>
            <View style={styles.nameBlock}>
              <AppText variant="body" numberOfLines={1} style={styles.nameText}>
                {displayName}
              </AppText>
              {user.identityVerified ? (
                <VerifiedBadge size={14} gender={user.identityGender} />
              ) : null}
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
                <Ionicons name="videocam" size={14} color={colors.onPrimary} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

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
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    statusDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
    },
    statusText: {
      color: '#FFFFFF',
      fontSize: 9,
      lineHeight: 11,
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
      gap: 4,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    infoColumn: {
      flex: 1,
      flexShrink: 1,
      paddingEnd: 2,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: NAME_ROW_GAP,
    },
    miniAvatar: {
      width: MINI_AVATAR_SIZE,
      height: MINI_AVATAR_SIZE,
      borderRadius: MINI_AVATAR_SIZE / 2,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.22)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.5)',
      flexShrink: 0,
    },
    miniAvatarImage: {
      width: '100%',
      height: '100%',
    },
    miniAvatarInitials: {
      color: '#FFFFFF',
      fontSize: 10,
      lineHeight: 12,
      fontWeight: '700',
    },
    nameBlock: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: NAME_ROW_GAP,
    },
    nameText: {
      flexShrink: 1,
      color: '#FFFFFF',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '600',
      textShadowColor: 'rgba(0,0,0,0.55)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    countryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    flagChip: {
      height: 18,
      minWidth: 22,
      paddingHorizontal: 3,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.42)',
    },
    flag: {
      fontSize: 13,
      lineHeight: 15,
    },
    countryText: {
      flexShrink: 1,
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '600',
    },
    pricePill: {
      flexShrink: 0,
      height: 21,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.7)',
      overflow: 'hidden',
      shadowColor: '#FFB300',
      shadowOpacity: 0.55,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
    priceText: {
      fontSize: 10,
      fontWeight: '800',
      color: GOLD_INK,
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.2,
    },
    callButton: {
      flexShrink: 0,
      width: 28,
      height: 28,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
