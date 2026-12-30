import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { trackAction } from '@/features/activity/tracker';
import { useFeature } from '@/features/featureControls';
import { fetchWelcomeCallStatus, type WelcomeCallStatus } from '@/features/calls/api';
import { useI18n } from '@/i18n';

const DISMISS_KEY_PREFIX = 'sigo.welcome-call.banner.dismissed.v1.';
const CACHE_TTL_MS = 5 * 60_000;

let cache: { userId: string; at: number; status: WelcomeCallStatus | null } | null = null;

/**
 * Yeni üyenin kendi hoş geldin dakikası kartı: hakkı varsa ve kullanmadıysa
 * görünür. Coin bakiyesi sıfır olsa bile ilk dakikaların platform tarafından
 * karşılandığını ve aramayı cevaplayan kişiye hediye yazıldığını açıkça söyler.
 * Kullanıcı kapattığında, hak kullanıldığında veya uygun değilse bir daha
 * çizilmez.
 */
export function WelcomeCallBanner({
  style,
  withCta = false,
}: {
  style?: StyleProp<ViewStyle>;
  /** Arama geçmişi ekranında Keşfet'e götüren düğme çizilir. */
  withCta?: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const bannerOn = useFeature('calls.welcome_minutes');
  const [status, setStatus] = useState<WelcomeCallStatus | null>(null);
  const requestedRef = useRef<string | null>(null);

  const load = useCallback(() => {
    if (!userId || !bannerOn) return;
    if (requestedRef.current === userId) return;
    requestedRef.current = userId;
    const fresh = cache && cache.userId === userId && Date.now() - cache.at < CACHE_TTL_MS;
    if (fresh) {
      setStatus(cache?.status ?? null);
      return;
    }
    void (async () => {
      try {
        const [dismissed, next] = await Promise.all([
          AsyncStorage.getItem(`${DISMISS_KEY_PREFIX}${userId}`),
          fetchWelcomeCallStatus(),
        ]);
        const value = dismissed === '1' ? null : next;
        cache = { userId, at: Date.now(), status: value };
        setStatus(value);
        if (value?.eligible && !value.used && value.minutes > 0) {
          trackAction('welcome_call_banner_shown', { minutes: value.minutes });
        }
      } catch {
        // Ağ hatası: kart çizilmez, sonraki odaklanmada yeniden denenir.
        requestedRef.current = null;
      }
    })();
  }, [bannerOn, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const dismiss = useCallback(() => {
    setStatus(null);
    if (userId) {
      cache = { userId, at: Date.now(), status: null };
      void AsyncStorage.setItem(`${DISMISS_KEY_PREFIX}${userId}`, '1').catch(() => undefined);
    }
    trackAction('welcome_call_banner_dismissed', {});
  }, [userId]);

  const openDiscover = useCallback(() => {
    trackAction('welcome_call_banner_tapped', {});
    router.push('/(tabs)');
  }, [router]);

  if (!bannerOn || !userId || !status) return null;
  if (!status.eligible || status.used || status.minutes <= 0) return null;

  // Sunucudan biçimli Dolar gelmezse (ayar boş) hediye cümlesi hiç çizilmez.
  const bonusText = Number(status.bonusUsd) > 0 ? status.bonusUsd.trim() : '';

  return (
    <View style={[styles.card, style]}>
      <View style={styles.headRow}>
        <View style={styles.iconWrap}>
          <Ionicons name="card" size={18} color={colors.coin} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>
            {t('calls.welcomeBannerTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('calls.welcomeBannerBody', { minutes: status.minutes })}
          </AppText>
          {bonusText ? (
            <AppText variant="caption" color={colors.coin}>
              {t('calls.welcomeBannerGift', { amount: bonusText })}
            </AppText>
          ) : null}
          {status.cardValidHours > 0 ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {t('calls.welcomeBannerExpiry', { hours: status.cardValidHours })}
            </AppText>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('gender.bannerDismiss')}
          hitSlop={10}
          onPress={dismiss}
          style={{ padding: 2 }}
        >
          <Ionicons name="close" size={18} color={colors.muted} />
        </Pressable>
      </View>
      {withCta ? (
        <Pressable
          accessibilityRole="button"
          onPress={openDiscover}
          style={({ pressed }) => [styles.cta, pressed ? { opacity: 0.85 } : null]}
        >
          <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '700' }}>
            {t('calls.welcomeBannerCta')}
          </AppText>
          <Ionicons name="arrow-forward" size={14} color={colors.onPrimary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles: {
  card: ViewStyle;
  headRow: ViewStyle;
  iconWrap: ViewStyle;
  cta: ViewStyle;
} = {
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.coinSoft,
    backgroundColor: colors.coinSoft,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    width: '100%',
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.coin,
  },
};
