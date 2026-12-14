import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { AppText } from './AppText';
import { VIP_COLORS, VIP_GOLD_GRADIENT } from '@/features/vip/vipTheme';

type VipBadgeSize = 'xs' | 'sm' | 'md';

interface VipBadgeProps {
  size?: VipBadgeSize;
  /** Yalnızca taç ikonu göster (dar alanlar için). */
  iconOnly?: boolean;
}

const SIZES: Record<VipBadgeSize, { icon: number; font: number; padH: number; padV: number; gap: number }> = {
  xs: { icon: 9, font: 8, padH: 4, padV: 1, gap: 2 },
  sm: { icon: 11, font: 9, padH: 6, padV: 2, gap: 3 },
  md: { icon: 14, font: 12, padH: 9, padV: 3, gap: 4 },
};

/**
 * Sunucu doğrulamalı VIP rozeti. Yalnızca `get_vip_flags` VIP döndürdüğünde
 * gösterilmelidir; bileşen kendi başına yetki kontrolü yapmaz.
 */
export function VipBadge({ size = 'sm', iconOnly = false }: VipBadgeProps) {
  const dims = SIZES[size];
  return (
    <LinearGradient
      colors={[...VIP_GOLD_GRADIENT]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: dims.gap,
        paddingHorizontal: iconOnly ? dims.padV + 1 : dims.padH,
        paddingVertical: dims.padV,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.35)',
        alignSelf: 'flex-start',
      }}
    >
      <MaterialCommunityIcons name="crown" size={dims.icon} color={VIP_COLORS.goldInk} />
      {iconOnly ? null : (
        <View>
          <AppText
            style={{
              color: VIP_COLORS.goldInk,
              fontSize: dims.font,
              fontWeight: '800',
              letterSpacing: 0.8,
            }}
          >
            VIP
          </AppText>
        </View>
      )}
    </LinearGradient>
  );
}
