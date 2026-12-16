import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { colors, radius } from '@/constants/theme';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { useVipFlags } from '@/features/vip/flagsCache';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { AppText } from './AppText';
import { AvatarFrame, type AvatarFrameStyle } from './AvatarFrame';

interface AvatarProps {
  uri?: string | null;
  /** Avatar yoksa gösterilecek baş harfler için ad. */
  name?: string | null;
  size?: number;
  /** Sahibinin taktığı çerçeveyi göstermek için kullanıcı kimliği. */
  userId?: string | null;
  /** Önizleme için doğrudan çerçeve; verilirse userId yok sayılır. */
  frame?: AvatarFrameStyle | null;
  /** Verilirse avatar dokunulabilir olur (örn. tam ekran görüntüleme). */
  onPress?: () => void;
  /** Dokunulabilir avatar için erişilebilirlik etiketi. */
  accessibilityLabel?: string;
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({
  uri,
  name,
  size = 52,
  userId,
  frame,
  onPress,
  accessibilityLabel,
}: AvatarProps) {
  const fetched = useAvatarFrame(userId);
  const activeFrame = frame !== undefined ? frame : fetched;
  const flags = useVipFlags(userId);
  const initials = initialsOf(name);
  const showVip = flags.showBadge && size >= 20;
  const vipSize = Math.min(26, Math.max(12, Math.round(size * 0.42)));
  const vipBorder = size < 32 ? 1 : 1.5;

  const content = (
    <View>
      <AvatarFrame frame={activeFrame} size={size}>
        {(innerSize) =>
          uri ? (
            <Image
              source={{ uri }}
              style={{
                width: innerSize,
                height: innerSize,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : (
            <View
              style={{
                width: innerSize,
                height: innerSize,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {initials ? (
                <AppText variant="heading">{initials}</AppText>
              ) : (
                <Ionicons name="person" size={innerSize * 0.42} color={colors.muted} />
              )}
            </View>
          )
        }
      </AvatarFrame>
      {showVip ? (
        <LinearGradient
          colors={[VIP_COLORS.gold, VIP_COLORS.goldDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: vipSize,
            height: vipSize,
            borderRadius: vipSize / 2,
            borderWidth: vipBorder,
            borderColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons
            name="crown"
            size={Math.round(vipSize * 0.58)}
            color={VIP_COLORS.goldInk}
          />
        </LinearGradient>
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
    >
      {content}
    </Pressable>
  );
}
