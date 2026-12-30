import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { ProfilePresence } from '@/features/discover/types';
import { useI18n } from '@/i18n';

/**
 * Hikâye izleyicisinin altındaki yazar arama çubuğu: çevrimiçi durum, dakika
 * başına coin ücreti ve "Ara" düğmesi. Kendi hikâyende çizilmez.
 */
export interface StoryAuthorCallBarProps {
  username: string;
  pricePerMinute: number | null;
  presence: ProfilePresence | null;
  onCall: () => void;
}

export function StoryAuthorCallBar({
  username,
  pricePerMinute,
  presence,
  onCall,
}: StoryAuthorCallBarProps) {
  const { t, formatNumber } = useI18n();
  const hasPrice = typeof pricePerMinute === 'number' && pricePerMinute > 0;
  const statusLabel = presence
    ? presence.isOnline
      ? t('discover.online')
      : t('discover.offline')
    : null;

  return (
    <View style={styles.row}>
      {statusLabel || hasPrice ? (
        <View style={styles.info}>
          {statusLabel ? (
            <View style={styles.item}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: presence?.isOnline ? colors.success : 'rgba(255,255,255,0.5)' },
                ]}
              />
              <AppText
                variant="small"
                color={presence?.isOnline ? colors.success : 'rgba(255,255,255,0.78)'}
                numberOfLines={1}
                style={styles.statusText}
              >
                {statusLabel}
              </AppText>
            </View>
          ) : null}
          {statusLabel && hasPrice ? <View style={styles.divider} /> : null}
          {hasPrice ? (
            <View style={styles.item}>
              <Ionicons name="logo-bitcoin" size={12} color="#F6D48B" />
              <AppText
                variant="small"
                color="#F6D48B"
                numberOfLines={1}
                style={styles.priceText}
                accessibilityLabel={t('discover.pricePerMinute', { price: formatNumber(pricePerMinute) })}
              >
                {t('discover.pricePerMinute', { price: formatNumber(pricePerMinute) })}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.infoSpacer} />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('story.player.call')} · ${username}`}
        onPress={onCall}
        hitSlop={6}
        style={({ pressed }) => [styles.callButton, pressed ? styles.callButtonPressed : null]}
      >
        <LinearGradient
          colors={['#FF3D7F', '#FF7A45', '#FFA53D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.callGradient}
        >
          <Ionicons name="call" size={16} color="#FFFFFF" />
          <AppText style={styles.callLabel}>{t('story.player.call')}</AppText>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  info: {
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(18,18,22,0.55)',
  },
  infoSpacer: { flex: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, minWidth: 0 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontWeight: '600', flexShrink: 1 },
  priceText: { fontWeight: '700', flexShrink: 1 },
  divider: { width: 1, height: 14, backgroundColor: 'rgba(255,255,255,0.22)' },
  callButton: {
    borderRadius: radius.full,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  callButtonPressed: { opacity: 0.86, transform: [{ scale: 0.98 }] },
  callGradient: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.45)',
    overflow: 'hidden',
  },
  callLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
