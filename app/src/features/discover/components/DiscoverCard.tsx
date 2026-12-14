import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { DiscoverUser } from '@/features/discover/types';
import { useI18n } from '@/i18n';

const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)'] as const;
// Kart üzerindeki fiyat rozeti, başlıktaki coin çipiyle aynı altın dili konuşur.
const GOLD_PILL = ['#FFF4C7', '#FFD34D', '#F2A400'] as const;
const GOLD_INK = '#3A2200';

interface DiscoverCardProps {
  user: DiscoverUser;
  onPress: () => void;
  onCall: () => void;
  onReport: () => void;
}

function initialsOf(user: DiscoverUser): string {
  const base = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username;
  return base
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export function DiscoverCard({ user, onPress, onCall, onReport }: DiscoverCardProps) {
  const { t, language } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);
  const country = getCountry(user.countryCode);
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || `@${user.username}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`@${user.username}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.94 } : null]}
    >
      <View style={styles.media}>
        {user.avatarUrl && !imageFailed ? (
          <Image
            source={{ uri: user.avatarUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
            recyclingKey={user.id}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View style={styles.avatarFallback}>
            <AppText variant="title" color={colors.muted}>
              {initialsOf(user)}
            </AppText>
          </View>
        )}

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={[0.4, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        <View style={styles.statusPill}>
          {user.inCall ? (
            <PulseDot color={colors.warning} />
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

        <View style={styles.overlay}>
          <View style={styles.infoColumn}>
            <View style={styles.nameRow}>
              <AppText variant="body" numberOfLines={1} style={[styles.nameText, { flexShrink: 1 }]}>
                {displayName}
              </AppText>
              {user.identityVerified ? (
                <VerifiedBadge size={14} gender={user.identityGender} />
              ) : null}
              {user.isVip ? <VipBadge size="xs" /> : null}
            </View>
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
          <View style={styles.sideColumn}>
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
              <Ionicons name="videocam" size={17} color={colors.onPrimary} />
            </Pressable>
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
      aspectRatio: 2 / 3,
      backgroundColor: colors.surfaceStrong,
    },
    avatarFallback: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    scrim: {
      position: 'absolute',
      start: 0,
      end: 0,
      bottom: 0,
      height: '52%',
    },
    statusPill: {
      position: 'absolute',
      top: spacing.sm,
      start: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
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
    },
    reportButton: {
      position: 'absolute',
      top: spacing.sm,
      end: spacing.sm,
      width: 26,
      height: 26,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    overlay: {
      position: 'absolute',
      start: 10,
      end: 10,
      bottom: 10,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.sm,
    },
    infoColumn: {
      flex: 1,
      flexShrink: 1,
      paddingEnd: 6,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    nameText: {
      color: '#FFFFFF',
      fontWeight: '600',
    },
    countryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 3,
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
    sideColumn: {
      flexShrink: 0,
      alignItems: 'flex-end',
      gap: 6,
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
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
