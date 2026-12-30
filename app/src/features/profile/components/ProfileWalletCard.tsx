import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { useTheme } from '@/features/theme/ThemeProvider';

/**
 * Cüzdan odaklı profil düzeninin bakiye kartı: coin karşılığı ve doğrudan
 * yükleme aksiyonu. Bakiye sunucudan gelen coin cüzdanı anlık görüntüsüdür;
 * burada hiçbir tutar para olarak gösterilmez.
 */
export function ProfileWalletCard({
  balance,
  loading,
  onWallet,
  onTopUp,
}: {
  balance: number | null;
  loading?: boolean;
  onWallet: () => void;
  onTopUp: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profile.walletCardTitle')}
      onPress={onWallet}
      style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
    >
      <LinearGradient
        colors={
          dark
            ? ['#5A1747', '#33103C', '#1C0A24']
            : ['#FFD9EC', '#F3D6FF', '#FFFFFF']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: dark ? 'rgba(255,22,133,0.4)' : '#FFC2DB',
          paddingHorizontal: 14,
          paddingVertical: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 11,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            end: -26,
            top: -34,
            width: 104,
            height: 104,
            borderRadius: 52,
            backgroundColor: dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.6)',
          }}
        />
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.85)',
          }}
        >
          <Ionicons name="ellipse" size={19} color={dark ? '#FFD76E' : '#C9972B'} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <AppText
            color={dark ? '#FFFFFF' : colors.text}
            numberOfLines={1}
            style={{ fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.6 }}
          >
            {loading || balance === null ? '—' : `${formatNumber(balance)} ${t('wallet.coinUnit')}`}
          </AppText>
          <AppText
            color={dark ? 'rgba(255,255,255,0.7)' : colors.textSecondary}
            numberOfLines={1}
            style={{ fontSize: 11.5, fontWeight: '600' }}
          >
            {t('profile.walletBalanceCaption')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.topUp')}
          onPress={onTopUp}
          hitSlop={6}
          style={({ pressed }) => ({
            height: 40,
            paddingHorizontal: 14,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 5,
            backgroundColor: dark ? '#FFFFFF' : colors.background,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          })}
        >
          <Ionicons name="add" size={16} color={colors.accent} />
          <AppText color={colors.accent} style={{ fontSize: 12.5, fontWeight: '800' }}>
            {t('profile.topUp')}
          </AppText>
        </Pressable>
      </LinearGradient>
    </Pressable>
  );
}
