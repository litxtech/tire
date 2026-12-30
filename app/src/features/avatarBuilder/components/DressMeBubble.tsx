import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { useReduceMotion } from '../useReduceMotion';

interface DressMeBubbleProps {
  /** Verilirse balon düğme olur (kendi profilimde karakter düzenlemeye götürür). */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  animate?: boolean;
}

/**
 * Üşüyen temel karakterin (atlet/şort) yanında beliren "Beni giydir"
 * balonu. Metin hesabın diline göre yerelleştirilir; kendi profilde
 * dokununca karakter düzenleme ekranını açar.
 */
export function DressMeBubble({ onPress, style, animate = true }: DressMeBubbleProps) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const reduceMotion = useReduceMotion();
  const motion = animate && !reduceMotion;
  const dark = mode === 'dark';
  const background = dark ? '#1E3A5F' : '#F0F7FF';
  const border = dark ? '#60A5FA' : '#93C5FD';
  const textColor = dark ? '#DBEAFE' : '#1D4ED8';
  const iconColor = dark ? '#93C5FD' : '#3B82F6';

  // State ile tutulan animasyon değerleri: React Compiler render sırasında
  // ref okumayı yasaklıyor.
  const [pop] = useState(() => new Animated.Value(motion ? 0 : 1));
  const [float] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!motion) {
      pop.stopAnimation();
      float.stopAnimation();
      pop.setValue(1);
      float.setValue(0);
      return;
    }
    pop.setValue(0);
    const appear = Animated.spring(pop, {
      toValue: 1,
      friction: 6,
      tension: 90,
      useNativeDriver: true,
    });
    const bob = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1250,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1250,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    appear.start();
    bob.start();
    return () => {
      appear.stop();
      bob.stop();
    };
  }, [motion, pop, float]);

  const bubble = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: border,
        backgroundColor: background,
        shadowColor: '#1D4ED8',
        shadowOpacity: dark ? 0 : 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: dark ? 0 : 3,
      }}
    >
      <Ionicons name="snow" size={13} color={iconColor} />
      <AppText
        numberOfLines={1}
        style={{ fontSize: 12.5, lineHeight: 16, fontWeight: '800', color: textColor }}
      >
        {t('character.dressMe')}
      </AppText>
      {/* Karaktere doğru bakan küçük konuşma balonu kuyruğu. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 17,
          bottom: -5,
          width: 9,
          height: 9,
          backgroundColor: background,
          borderRightWidth: 1.5,
          borderBottomWidth: 1.5,
          borderColor: border,
          borderBottomRightRadius: 2,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );

  return (
    <Animated.View
      style={[
        {
          transform: [
            {
              translateY: float.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -4],
              }),
            },
            {
              scale: pop.interpolate({
                inputRange: [0, 1],
                outputRange: [0.84, 1],
              }),
            },
          ],
        },
        style,
      ]}
    >
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('character.dressMe')}
          hitSlop={8}
          onPress={onPress}
          style={({ pressed }) => ({ opacity: pressed ? 0.82 : 1 })}
        >
          {bubble}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={t('character.dressMe')}>
          {bubble}
        </View>
      )}
    </Animated.View>
  );
}
