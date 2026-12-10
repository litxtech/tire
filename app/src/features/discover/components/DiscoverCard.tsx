import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { DiscoverUser } from '@/features/discover/types';
import { useI18n } from '@/i18n';

interface DiscoverCardProps {
  user: DiscoverUser;
  onPress: () => void;
  onCall: () => void;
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

export function DiscoverCard({ user, onPress, onCall }: DiscoverCardProps) {
  const { t, language } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);
  const country = getCountry(user.countryCode);
  const statusColor = user.isOnline ? colors.success : colors.muted;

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

        <View style={styles.statusPill}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <AppText variant="small" color={user.isOnline ? colors.success : colors.textSecondary}>
            {user.isOnline ? t('discover.online') : t('discover.offline')}
          </AppText>
        </View>
      </View>

      <View style={styles.info}>
        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
          @{user.username}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {country ? (
            <AppText style={{ fontSize: 14 }}>{flagEmoji(country.code)}</AppText>
          ) : (
            <Ionicons name="earth-outline" size={13} color={colors.muted} />
          )}
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
            {country ? countryName(country, language) : '—'}
          </AppText>
        </View>

        <View style={styles.bottomRow}>
          <View style={styles.pricePill}>
            <Ionicons name="logo-bitcoin" size={13} color={colors.coin} />
            <AppText variant="small" color={colors.coin} numberOfLines={1}>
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
            style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.75 } : null]}
          >
            <Ionicons name="videocam" size={16} color={colors.accent} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  media: {
    width: '100%',
    aspectRatio: 3 / 4,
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
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  info: {
    padding: spacing.md,
    gap: 4,
    minHeight: 110,
  },
  bottomRow: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  pricePill: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.coinSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  callButton: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
