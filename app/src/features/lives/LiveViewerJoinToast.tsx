import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { LiveViewerJoinAlert } from './useLiveViewerPresence';

interface LiveViewerJoinToastProps {
  alert: LiveViewerJoinAlert | null;
  /** Uyarıya dokununca modern izleyici listesi açılır. */
  onOpen: () => void;
}

/**
 * Yayına yeni izleyici katıldığında beliren modern uyarı şeridi. Üstteki
 * yayıncı kontrollerinin altında, ekranın ortasında durur; kendiliğinden
 * silinir, dokunulursa izleyici listesini açar.
 */
export function LiveViewerJoinToast({ alert, onOpen }: LiveViewerJoinToastProps) {
  const { t } = useI18n();
  // Animasyon değeri render sırasında okunur; ref yerine state ile üretilir.
  const [enter] = useState(() => new Animated.Value(0));
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    if (!alert) {
      lastKey.current = null;
      return;
    }
    if (lastKey.current === alert.key) return;
    lastKey.current = alert.key;
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [alert, enter]);

  if (!alert) return null;

  const name = alert.viewer.displayName || `@${alert.viewer.username ?? t('common.user')}`;
  const title = t('live.viewerJoined', { name });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          opacity: enter,
          transform: [
            {
              translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }),
            },
            {
              scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
            },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} — ${t('live.viewerListOpen')}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.card, pressed ? { opacity: 0.9 } : null]}
      >
        <LinearGradient
          colors={['rgba(76,29,149,0.95)', 'rgba(15,17,26,0.96)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(236,72,153,0.55)', 'rgba(56,189,248,0.35)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.edge}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['#A855F7', '#EC4899']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.ring}
        >
          <View style={styles.ringInner}>
            <Avatar
              uri={alert.viewer.avatarUrl}
              name={alert.viewer.displayName}
              userId={alert.viewer.userId}
              size={30}
            />
          </View>
        </LinearGradient>
        <View style={styles.textCol}>
          <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          <View style={styles.liveRow}>
            <PulseDot size={5} color="#4ADE80" />
            <AppText variant="small" color="rgba(255,255,255,0.68)" style={styles.liveText}>
              {t('live.badge')}
            </AppText>
          </View>
        </View>
        {alert.extraCount > 0 ? (
          <View style={styles.morePill}>
            <AppText variant="small" color="#FFFFFF" style={styles.moreText}>
              +{alert.extraCount}
            </AppText>
          </View>
        ) : null}
        <View style={styles.chevron}>
          <Ionicons name="people" size={15} color="rgba(255,255,255,0.86)" />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    zIndex: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 340,
    paddingVertical: 8,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: 'rgba(15,17,26,0.94)',
    shadowColor: '#7C3AED',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(244,114,182,0.5)',
    opacity: 0.75,
  },
  ring: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F111A',
    overflow: 'hidden',
  },
  textCol: {
    flexShrink: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontWeight: '700',
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  liveText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  morePill: {
    minWidth: 26,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(236,72,153,0.34)',
    borderWidth: 1,
    borderColor: 'rgba(244,114,182,0.5)',
    alignItems: 'center',
  },
  moreText: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
});
