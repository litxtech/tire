import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VipBadge } from '@/components/ui/VipBadge';
import { useAuth } from '@/contexts/AuthContext';
import { readMyProfileCache } from '@/features/profile/myProfileCache';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { VIP_COLORS, VIP_GOLD_GRADIENT } from '../vipTheme';
import type { VipLevel } from '../types';
import { VipWindowFrame } from './VipWindowFrame';
import { useI18n, type TranslationKey } from '@/i18n';

interface VipPurchaseCelebrationProps {
  visible: boolean;
  level: VipLevel | null;
  onClose: () => void;
  onCustomize: () => void;
}

const UNLOCKED_KEYS: { icon: keyof typeof Ionicons.glyphMap; labelKey: TranslationKey }[] = [
  { icon: 'sparkles-outline', labelKey: 'vip.unlock.frame' },
  { icon: 'ribbon-outline', labelKey: 'vip.benefit.badge' },
  { icon: 'color-palette-outline', labelKey: 'vip.theme.title' },
  { icon: 'headset-outline', labelKey: 'vip.benefit.support' },
];

/**
 * VIP satın alımı doğrulandıktan sonra gösterilen kutlama katmanı: kullanıcının
 * kendi profili seviyesine göre Aurora çerçevesiyle sahnede görünür, açılan
 * ayrıcalıklar özetlenir ve doğrudan profil süslemeye yönlendirilir.
 */
export function VipPurchaseCelebration({
  visible,
  level,
  onClose,
  onCustomize,
}: VipPurchaseCelebrationProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const reduceMotion = useReduceMotion();
  const [enter] = useState(() => new Animated.Value(0));
  const mine = readMyProfileCache(user?.id)?.profile ?? null;
  const displayName =
    mine?.firstName?.trim() ||
    (mine?.username ? `@${mine.username}` : '') ||
    t('vip.celebrate.title');
  const avatarUrl = mine?.avatarUrl ?? null;

  useEffect(() => {
    if (!visible) {
      enter.setValue(0);
      return;
    }
    if (reduceMotion) {
      enter.setValue(1);
      return;
    }
    Animated.timing(enter, {
      toValue: 1,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, reduceMotion, enter]);

  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <LinearGradient
          colors={['rgba(27,11,49,0.92)', 'rgba(10,6,18,0.96)']}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View style={{ width: '100%', opacity: enter, transform: [{ scale }] }}>
          <LinearGradient
            colors={['rgba(245,196,81,0.18)', 'rgba(124,58,237,0.16)', 'rgba(255,255,255,0.04)']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.card}
          >
            <VipBadge size="md" animated />

            <VipWindowFrame level={level ?? 'member'} radius={16} thickness={4} style={{ width: 136 }}>
              <View style={styles.window}>
                {avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                ) : (
                  <LinearGradient
                    colors={['#3B2A66', '#150B24']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                )}
                <LinearGradient
                  colors={['rgba(0,0,0,0)', 'rgba(10,6,18,0.88)']}
                  locations={[0.4, 1]}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <View style={styles.windowAvatar}>
                  <Avatar uri={avatarUrl} name={displayName} userId={user?.id} size={38} />
                </View>
                <AppText
                  variant="caption"
                  color={VIP_COLORS.text}
                  numberOfLines={1}
                  style={{ fontWeight: '800', fontSize: 11 }}
                >
                  {displayName}
                </AppText>
              </View>
            </VipWindowFrame>

            <View style={{ alignItems: 'center', gap: 4 }}>
              <AppText
                style={{
                  fontSize: 24,
                  fontWeight: '900',
                  letterSpacing: 0.2,
                  color: VIP_COLORS.text,
                  textAlign: 'center',
                }}
              >
                {t('vip.celebrate.title')}
              </AppText>
              <AppText
                variant="small"
                color={VIP_COLORS.textSecondary}
                style={{ textAlign: 'center', lineHeight: 17 }}
              >
                {t('vip.celebrate.subtitle')}
              </AppText>
            </View>

            <View style={{ width: '100%', gap: 6 }}>
              <AppText
                variant="small"
                color={VIP_COLORS.gold}
                style={{ fontWeight: '800', letterSpacing: 0.4 }}
              >
                {t('vip.celebrate.unlocked')}
              </AppText>
              <View style={styles.chips}>
                {UNLOCKED_KEYS.map((item) => (
                  <View key={item.labelKey} style={styles.chip}>
                    <Ionicons name={item.icon} size={12} color={VIP_COLORS.gold} />
                    <AppText
                      variant="small"
                      color={VIP_COLORS.text}
                      style={{ fontSize: 11, fontWeight: '700' }}
                    >
                      {t(item.labelKey)}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={onCustomize}
              style={({ pressed }) => ({ width: '100%', opacity: pressed ? 0.86 : 1 })}
            >
              <LinearGradient
                colors={[...VIP_GOLD_GRADIENT]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryButton}
              >
                <Ionicons name="color-palette-outline" size={17} color={VIP_COLORS.goldInk} />
                <AppText
                  style={{
                    fontSize: 14,
                    fontWeight: '900',
                    color: VIP_COLORS.goldInk,
                  }}
                >
                  {t('vip.celebrate.customize')}
                </AppText>
              </LinearGradient>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => ({
                paddingVertical: 8,
                paddingHorizontal: 14,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <AppText variant="caption" color={VIP_COLORS.textSecondary} style={{ fontWeight: '700' }}>
                {t('vip.celebrate.explore')}
              </AppText>
            </Pressable>
          </LinearGradient>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: VIP_COLORS.border,
    paddingHorizontal: 20,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
  },
  window: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#150B24',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 10,
    overflow: 'hidden',
  },
  windowAvatar: {
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: VIP_COLORS.surface,
    borderWidth: 1,
    borderColor: VIP_COLORS.borderSoft,
  },
  primaryButton: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: VIP_COLORS.gold,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});
