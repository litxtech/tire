import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { profileVisuals } from '../profileVisuals';

function Chevron({ color, size = 16 }: { color: string; size?: number }) {
  const { isRTL } = useI18n();
  return (
    <Ionicons
      name={isRTL ? 'chevron-back' : 'chevron-forward'}
      size={size}
      color={color}
    />
  );
}

function QuickTile({
  label,
  icon,
  gradient,
  borderColor,
  textColor,
  iconBg,
  iconBorder,
  dark,
  onPress,
  indicator,
  accessibilityLabel,
}: {
  label: string;
  icon: ReactNode;
  gradient: [string, string];
  borderColor: string;
  textColor: string;
  iconBg: string;
  iconBorder?: string;
  dark?: boolean;
  onPress: () => void;
  indicator?: ReactNode;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        transform: [{ scale: pressed ? 0.97 : 1 }],
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height: 60,
          borderRadius: radius.lg - 2,
          borderWidth: 1,
          borderColor,
          paddingHorizontal: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          overflow: 'hidden',
          shadowColor: '#000000',
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
          elevation: 2,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            end: -12,
            bottom: -18,
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.34)',
          }}
        />
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            backgroundColor: iconBg,
            borderWidth: iconBorder ? 1 : 0,
            borderColor: iconBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon}
        </View>
        <AppText
          color={textColor}
          numberOfLines={1}
          style={{ flex: 1, fontSize: 12.5, lineHeight: 16, fontWeight: '800' }}
        >
          {label}
        </AppText>
        {indicator ? <View style={{ marginStart: 'auto' }}>{indicator}</View> : null}
      </LinearGradient>
    </Pressable>
  );
}

/** Profildeki para kısayolları: coin al, cüzdan, görevler ve VIP. */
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
  const { t } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const dark = isDarkTheme(mode);

  const walletGradient: [string, string] = dark
    ? ['#371026', '#1D0714']
    : ['#FFE7F3', '#FFD1E6'];
  const walletBorder = dark ? 'rgba(255,22,133,0.34)' : '#FFC2DB';
  const tasksGradient: [string, string] = dark
    ? ['#33260D', '#1B1206']
    : ['#FFF4D5', '#FFE4A6'];
  const tasksBorder = dark ? 'rgba(245,197,66,0.3)' : '#F3D184';
  const iconBg = dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.8)';
  const walletIconColor = dark ? '#FF5EA8' : '#FF1685';
  const buyCoinsOn = useFeature('profile.buy_coins');
  const walletOn = useFeature('profile.wallet');
  const tasksOn = useFeature('profile.tasks');
  const vipOn = useFeature('profile.vip');
  if (!buyCoinsOn && !walletOn && !tasksOn && !vipOn) return null;

  return (
    <View style={{ gap: 8 }}>
      {buyCoinsOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={onBuyCoins}
          style={({ pressed }) => ({
            opacity: pressed ? 0.92 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          <LinearGradient
            colors={visual.brandGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 58,
              borderRadius: radius.lg - 2,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              overflow: 'hidden',
              shadowColor: '#FF1685',
              shadowOpacity: 0.32,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 5 },
              elevation: 5,
            }}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.45, y: 1 }}
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '65%' }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                end: -18,
                top: -34,
                width: 92,
                height: 92,
                borderRadius: 46,
                backgroundColor: 'rgba(255,255,255,0.12)',
              }}
            />
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: 'rgba(255,255,255,0.2)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.32)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialCommunityIcons name="hand-coin" size={20} color="#FFE08A" />
            </View>
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              style={{ flex: 1, fontSize: 15.5, fontWeight: '800', letterSpacing: 0.1 }}
            >
              {t('wallet.buyCoins')}
            </AppText>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: 'rgba(255,255,255,0.22)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Chevron color="#FFFFFF" size={15} />
            </View>
          </LinearGradient>
        </Pressable>
      ) : null}

      {walletOn || tasksOn || vipOn ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {walletOn ? (
            <QuickTile
              label={t('profile.walletCardTitle')}
              icon={<Ionicons name="wallet" size={15} color={walletIconColor} />}
              gradient={walletGradient}
              borderColor={walletBorder}
              textColor={colors.text}
              iconBg={iconBg}
              dark={dark}
              onPress={onWallet}
            />
          ) : null}
          {tasksOn ? (
            <QuickTile
              label={t('tabs.tasks')}
              icon={<Ionicons name="trophy" size={15} color={colors.coin} />}
              gradient={tasksGradient}
              borderColor={tasksBorder}
              textColor={colors.text}
              iconBg={iconBg}
              dark={dark}
              onPress={onTasks}
            />
          ) : null}
          {vipOn ? (
            <QuickTile
              label={t('vip.entry.title')}
              accessibilityLabel={
                isVip ? `${t('vip.entry.title')} · ${t('vip.entry.active')}` : t('vip.entry.title')
              }
              icon={<MaterialCommunityIcons name="crown" size={16} color="#FFD36E" />}
              gradient={visual.vipGradient}
              borderColor="rgba(255,214,110,0.3)"
              textColor="#FFFFFF"
              iconBg="rgba(255,214,110,0.18)"
              iconBorder="rgba(255,214,110,0.28)"
              dark
              onPress={onVip}
              indicator={
                isVip ? <Ionicons name="checkmark-circle" size={15} color="#FFE08A" /> : undefined
              }
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
