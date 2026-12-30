import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useReducedMotion } from '@/features/nameBadges/useReducedMotion';
import { useI18n } from '@/i18n';
import type { NameBadgeDef } from '../types';
import {
  NameBadgeView,
  resolveBadgeDescription,
  resolveBadgeLabel,
} from './NameBadgeView';

const DEFAULT_COLOR = '#7C3AED';
const SCRIM = 'rgba(8, 10, 20, 0.55)';

function accentHex(value: string | null | undefined): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
}

function withAlpha(hex: string, alpha: number): string {
  const value = accentHex(hex) ?? DEFAULT_COLOR;
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Rozet bilgi kartı.
 *
 * Ekranı kaplamayan, ortada duran küçük bir karttır: arka plan karartılır ama
 * alttaki ekran görünür kalır. Kart yumuşak bir büyüme/süzülme animasyonuyla
 * açılır, dışına dokununca, kapat düğmesiyle veya geri tuşuyla kapanır.
 *
 * İçerik: rozetin kendisi (büyük boy), türü (Tik / Unvan), adı ve yöneticinin
 * girdiği açıklama. Açıklama boşsa türüne göre genel bir açıklama gösterilir.
 */
export function BadgeInfoSheet({
  badge,
  onClose,
}: {
  badge: NameBadgeDef;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const reduceMotion = useReducedMotion();
  const [closing, setClosing] = useState(false);
  const [opacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [scale] = useState(() => new Animated.Value(reduceMotion ? 1 : 0.9));
  const [translateY] = useState(() => new Animated.Value(reduceMotion ? 0 : 18));
  const [glow] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  useEffect(() => {
    if (reduceMotion) return;
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        damping: 16,
        stiffness: 240,
        mass: 0.7,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(glow, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [glow, opacity, reduceMotion, scale, translateY]);

  const close = useCallback(() => {
    if (closing) return;
    setClosing(true);
    if (reduceMotion) {
      onClose();
      return;
    }
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 130,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 0.94,
        duration: 130,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished) {
        onClose();
        return;
      }
      opacity.setValue(1);
      scale.setValue(1);
      setClosing(false);
    });
  }, [closing, onClose, opacity, reduceMotion, scale]);

  const isTitle = badge.kind === 'title';
  const kindText = t(isTitle ? 'nameBadge.infoKindTitle' : 'nameBadge.infoKindTick');
  const label = resolveBadgeLabel(badge.label, language);
  const description = resolveBadgeDescription(badge.description, language);
  const heading = label || kindText;
  const body = description || t(isTitle ? 'nameBadge.infoFallbackTitle' : 'nameBadge.infoFallbackTick');
  const accent = accentHex(badge.color) ?? DEFAULT_COLOR;
  const secondary = accentHex(badge.colorSecondary) ?? accent;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('nameBadge.infoClose')}
          />
        </Animated.View>

        {/* pointerEvents="box-none": kartın dışındaki boşluk da arka plana geçer. */}
        <Animated.View
          pointerEvents="box-none"
          style={[styles.cardWrap, { opacity, transform: [{ translateY }, { scale }] }]}
        >
          <View
            style={styles.card}
            accessibilityViewIsModal
            importantForAccessibility="yes"
          >
            <View style={styles.hero}>
              <LinearGradient
                colors={[
                  withAlpha(accent, 0.3),
                  withAlpha(secondary, 0.12),
                  'rgba(0, 0, 0, 0)',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Animated.View
                style={[
                  styles.halo,
                  { backgroundColor: withAlpha(accent, 0.18), opacity: glow },
                ]}
              />
              <View style={styles.heroBadge}>
                <NameBadgeView badge={badge} size="lg" pressable={false} />
              </View>
              <Pressable
                onPress={close}
                hitSlop={10}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={t('nameBadge.infoClose')}
              >
                <Ionicons name="close" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.body}>
              <View style={[styles.kindChip, { backgroundColor: withAlpha(accent, 0.14) }]}>
                <View style={[styles.kindDot, { backgroundColor: accent }]} />
                <AppText
                  variant="small"
                  color={colors.textSecondary}
                  style={styles.kindText}
                >
                  {kindText}
                </AppText>
              </View>
              <AppText variant="title" numberOfLines={2} style={styles.heading}>
                {heading}
              </AppText>
              <AppText variant="body" color={colors.textSecondary} style={styles.description}>
                {body}
              </AppText>
              <Pressable
                onPress={close}
                style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={t('nameBadge.infoClose')}
              >
                <AppText variant="body" color={colors.onPrimary} style={styles.ctaText}>
                  {t('nameBadge.infoClose')}
                </AppText>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

// Tema değişince palet renkleri yerinde güncellenir; stil tablosu da taze kalır.
const styles = themedStyles(() =>
  StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  backdrop: {
    backgroundColor: SCRIM,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 336,
  },
  card: {
    width: '100%',
    borderRadius: radius.xl,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  hero: {
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  halo: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  heroBadge: {
    maxWidth: '86%',
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.75,
  },
  body: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
  kindChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  kindDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  kindText: {
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  heading: {
    textAlign: 'center',
    fontWeight: '800',
  },
  description: {
    textAlign: 'center',
    lineHeight: 21,
  },
  cta: {
    alignSelf: 'stretch',
    height: 46,
    marginTop: 6,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  ctaText: {
    fontWeight: '700',
  },
  })
);
