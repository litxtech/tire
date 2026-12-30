import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

const HEADER_GLASS = 'rgba(10,8,16,0.42)';
const HEADER_GLASS_BORDER = 'rgba(255,255,255,0.32)';

/**
 * Kapak fotoğrafının üstünde yaşayan buzlu cam düğme. Profil başlığındaki tüm
 * üst aksiyonlar (davet, destek, yönetici, önizleme, ayarlar, ajans) aynı dili
 * paylaşsın diye tek yerde tutulur.
 */
export function HeaderGlassButton({
  icon,
  label,
  onPress,
  hint,
  unread = false,
  size = 38,
  iconSize,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  hint?: string;
  unread?: boolean;
  size?: number;
  iconSize?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        // Açık kapak fotoğraflarında beyaz ikonlar kaybolmasın diye koyu cam zemin.
        backgroundColor: HEADER_GLASS,
        borderWidth: 1,
        borderColor: HEADER_GLASS_BORDER,
        shadowColor: '#000000',
        shadowOpacity: 0.24,
        shadowRadius: 7,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
        opacity: pressed ? 0.78 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Ionicons name={icon} size={iconSize ?? (icon === 'add' ? 21 : 18)} color="#FFFFFF" />
      {unread ? (
        <View
          style={{
            position: 'absolute',
            top: 4,
            end: 4,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: '#FF4FA0',
            borderWidth: 1.5,
            borderColor: '#FFFFFF',
          }}
        />
      ) : null}
    </Pressable>
  );
}
