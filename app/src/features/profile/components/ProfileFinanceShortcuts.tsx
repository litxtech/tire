import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { profileVisuals } from '../profileVisuals';

function Chevron({ light = false }: { light?: boolean }) {
  const { isRTL } = useI18n();
  return (
    <Ionicons
      name={isRTL ? 'chevron-back' : 'chevron-forward'}
      size={16}
      color={light ? 'rgba(255,255,255,0.82)' : colors.muted}
    />
  );
}

/** Profildeki para kısayolları: coin al, görevler, cüzdan ve VIP. */
export function ProfileFinanceShortcuts({
  isVip,
  onBuyCoins,
  onTasks,
  onWallet,
  onVip,
}: {
  isVip: boolean;
  onBuyCoins: () => void;
  onTasks: () => void;
  onWallet: () => void;
  onVip: () => void;
}) {
  const { t, isRTL } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const chipBackground = isDarkTheme(mode) ? 'rgba(255,255,255,0.09)' : '#FFFFFF';

  return (
    <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
      <Pressable accessibilityRole="button" onPress={onBuyCoins}>
        {({ pressed }) => (
          <LinearGradient
            colors={visual.brandGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 54,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 18,
              opacity: pressed ? 0.88 : 1,
              shadowColor: '#FF1685',
              shadowOpacity: 0.3,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: 4,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="hand-coin" size={20} color="#FFE08A" />
              <AppText color="#FFFFFF" style={{ fontSize: 16, fontWeight: '800' }}>
                {t('wallet.buyCoins')}
              </AppText>
            </View>
            <View style={{ position: 'absolute', ...(isRTL ? { left: 18 } : { right: 18 }) }}>
              <Chevron light />
            </View>
          </LinearGradient>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={onTasks}
        style={({ pressed }) => ({
          height: 50,
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          opacity: pressed ? 0.82 : 1,
        })}
      >
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: colors.coinSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="trophy" size={15} color={colors.coin} />
        </View>
        <AppText style={{ flex: 1, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
          {t('tabs.tasks')}
        </AppText>
        <Chevron />
      </Pressable>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Pressable
          accessibilityRole="button"
          onPress={onWallet}
          style={({ pressed }) => ({
            flex: 1,
            height: 86,
            borderRadius: radius.lg,
            backgroundColor: visual.brandSoft,
            borderWidth: 1,
            borderColor: visual.brandBorder,
            padding: spacing.md,
            justifyContent: 'space-between',
            opacity: pressed ? 0.82 : 1,
          })}
        >
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: chipBackground,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet" size={15} color="#FF1685" />
          </View>
          <View style={{ gap: 1 }}>
            <AppText style={{ fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
              {t('profile.walletCardTitle')}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {t('profile.walletCardSubtitle')}
            </AppText>
          </View>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={onVip} style={{ flex: 1 }}>
          {({ pressed }) => (
            <LinearGradient
              colors={visual.vipGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                height: 86,
                borderRadius: radius.lg,
                padding: spacing.md,
                justifyContent: 'space-between',
                opacity: pressed ? 0.9 : 1,
                overflow: 'hidden',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: 'rgba(255,214,110,0.18)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MaterialCommunityIcons name="crown" size={16} color="#FFD36E" />
                </View>
                {isVip ? (
                  <View
                    style={{
                      backgroundColor: 'rgba(255,214,110,0.2)',
                      borderRadius: radius.full,
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                    }}
                  >
                    <AppText variant="small" color="#FFE08A" style={{ fontWeight: '700' }}>
                      {t('vip.entry.active')}
                    </AppText>
                  </View>
                ) : (
                  <Chevron light />
                )}
              </View>
              <View style={{ gap: 1, paddingRight: 12 }}>
                <AppText color="#FFFFFF" style={{ fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
                  {t('vip.entry.title')}
                </AppText>
                <AppText
                  variant="small"
                  color="rgba(255,255,255,0.8)"
                  numberOfLines={1}
                >
                  {isVip ? t('profile.vipSubtitle') : t('vip.entry.subtitle')}
                </AppText>
              </View>
            </LinearGradient>
          )}
        </Pressable>
      </View>
    </View>
  );
}
