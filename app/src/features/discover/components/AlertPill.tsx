import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, themedStyles } from '@/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface AlertPillProps {
  icon: IconName;
  label: string;
  /** Gradyanın iki ucu: koyu yazıyla okunaklı açık tonlar. */
  colors: [string, string];
  /** Metin ve sağ ok rengi. */
  tint: string;
  iconColor: string;
  shadowColor: string;
  onPress: () => void;
}

/**
 * Keşfet yüzey uyarılarının ortak kapsülü: başlığın altındaki tek satırlık
 * kompakt etiket (ikon + metin + sağ ok). Dokununca ilgili yüzeyi açar ve
 * uyarıyı söndürür.
 */
export function AlertPill({
  icon,
  label,
  colors,
  tint,
  iconColor,
  shadowColor,
  onPress,
}: AlertPillProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { shadowColor },
        pressed ? { opacity: 0.9 } : null,
      ]}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.icon}>
        <Ionicons name={icon} size={10} color={iconColor} />
      </View>
      <AppText color={tint} numberOfLines={1} style={styles.text}>
        {label}
      </AppText>
      <Ionicons name="chevron-forward" size={12} color={tint} />
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      maxWidth: '92%',
      paddingLeft: 5,
      paddingRight: 8,
      paddingVertical: 4,
      borderRadius: radius.full,
      overflow: 'hidden',
      shadowOpacity: 0.3,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    },
    icon: {
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    text: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '800',
      flexShrink: 1,
    },
  })
);
