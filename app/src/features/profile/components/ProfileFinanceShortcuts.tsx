import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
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
  rightIndicator,
  accessibilityLabel,
}: {
  label: string;
  icon: ReactNode;
  gradient: [string, string];
  borderColor: string;
  textColor: string;
  iconBg: string;
  iconBorder?: string;
  dark: boolean;
  onPress: () => void;
  rightIndicator: ReactNode;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, opacity: pressed ? 0.86 : 1 })}
    >
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height: 90,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor,
          padding: 10,
          justifyContent: 'space-between',
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            end: -18,
            bottom: -24,
            width: 68,
            height: 68,
            borderRadius: 34,
            backgroundColor: dark ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.36)',
          }}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: iconBg,
              borderWidth: iconBorder ? 1 : 0,
              borderColor: iconBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </View>
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.55)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {rightIndicator}
          </View>
        </View>
        <AppText
          color={textColor}
          numberOfLines={2}
          style={{ fontSize: 13, lineHeight: 15, fontWeight: '800' }}
        >
          {label}
        </AppText>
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
  const { t, isRTL } = useI18n();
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
  const iconBg = dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.78)';
  const arrowColor = dark ? 'rgba(255,255,255,0.62)' : 'rgba(17,20,24,0.45)';
  const walletIconColor = dark ? '#FF5EA8' : '#FF1685';
  const buyCoinsOn = useFeature('profile.buy_coins');
  const walletOn = useFeature('profile.wallet');
  const tasksOn = useFeature('profile.tasks');
  const vipOn = useFeature('profile.vip');
  if (!buyCoinsOn && !walletOn && !tasksOn && !vipOn) return null;

  return (
    <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
      {buyCoinsOn ? (
      <Pressable
        accessibilityRole="button"
        onPress={onBuyCoins}
        style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
      >
        <LinearGradient
          colors={visual.brandGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            height: 62,
            borderRadius: 22,
            paddingHorizontal: 14,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            overflow: 'hidden',
            shadowColor: '#FF1685',
            shadowOpacity: 0.3,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
            elevation: 4,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              ...(isRTL ? { left: -16 } : { right: -16 }),
              top: -28,
              width: 110,
              height: 110,
              borderRadius: 55,
              backgroundColor: 'rgba(255,255,255,0.1)',
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              ...(isRTL ? { left: 42 } : { right: 42 }),
              bottom: -38,
              width: 82,
              height: 82,
              borderRadius: 41,
              backgroundColor: 'rgba(255,255,255,0.08)',
            }}
          />
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: 'rgba(255,255,255,0.18)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.26)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialCommunityIcons name="hand-coin" size={22} color="#FFE08A" />
          </View>
          <AppText
            color="#FFFFFF"
            numberOfLines={1}
            style={{ flex: 1, fontSize: 16, fontWeight: '800' }}
          >
            {t('wallet.buyCoins')}
          </AppText>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: 'rgba(255,255,255,0.18)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Chevron color="#FFFFFF" size={17} />
          </View>
        </LinearGradient>
      </Pressable>
      ) : null}

      {walletOn || tasksOn || vipOn ? (
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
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
          rightIndicator={<Chevron color={arrowColor} size={14} />}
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
          rightIndicator={<Chevron color={arrowColor} size={14} />}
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
          iconBorder="rgba(255,214,110,0.25)"
          dark
          onPress={onVip}
          rightIndicator={
            isVip ? (
              <Ionicons name="checkmark" size={14} color="#FFE08A" />
            ) : (
              <Chevron color="rgba(255,255,255,0.78)" size={14} />
            )
          }
        />
        ) : null}
      </View>
      ) : null}
    </View>
  );
}
