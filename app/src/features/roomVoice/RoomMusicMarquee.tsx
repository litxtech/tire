import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';

interface RoomMusicMarqueeProps {
  title: string;
  style?: StyleProp<ViewStyle>;
}

const MARQUEE_GAP = 56;

/**
 * Yetkisiz (lider/moderatör dışı) dinleyiciler için sade müzik şeridi.
 * Yalnızca çalan şarkının adı üstteki ince şeritte sağdan sola doğru akar,
 * uçtan çıkınca kesintisiz olarak tekrar gelir. Kontrol, arama, listeye ekleme
 * veya panel açma düğmesi içermez; yetkisi olmayan üye YouTube müziğini
 * yönetemez.
 */
export function RoomMusicMarquee({ title, style }: RoomMusicMarqueeProps) {
  const cleanTitle = title.trim();
  const [viewportWidth, setViewportWidth] = useState(0);
  const [measured, setMeasured] = useState<{ title: string; width: number } | null>(null);
  const [translateX] = useState(() => new Animated.Value(0));
  const textWidth = measured && measured.title === cleanTitle ? measured.width : 0;

  useEffect(() => {
    if (!cleanTitle || textWidth <= 0 || viewportWidth <= 0) {
      translateX.stopAnimation();
      translateX.setValue(0);
      return undefined;
    }
    translateX.stopAnimation();
    translateX.setValue(0);
    const distance = textWidth + MARQUEE_GAP;
    const speed = 58;
    const duration = Math.max(6500, Math.round((distance / speed) * 1000));
    const animation = Animated.loop(
      Animated.timing(translateX, {
        toValue: -distance,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [cleanTitle, textWidth, viewportWidth, translateX]);

  if (!cleanTitle) return null;

  const handleTextLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width <= 0) return;
    setMeasured((prev) => {
      if (prev && prev.title === cleanTitle && Math.abs(prev.width - width) <= 0.5) return prev;
      return { title: cleanTitle, width };
    });
  };

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - viewportWidth) > 0.5) setViewportWidth(width);
  };

  return (
    <View
      accessible
      accessibilityLabel={cleanTitle}
      style={[styles.wrap, style]}
    >
      <Ionicons name="musical-note" size={14} color={colors.accent} />
      <View style={styles.viewport} onLayout={handleViewportLayout}>
        <Animated.View style={[styles.track, { transform: [{ translateX }] }]}>
          <AppText
            variant="small"
            color={colors.text}
            numberOfLines={1}
            onLayout={handleTextLayout}
            style={styles.text}
          >
            {cleanTitle}
          </AppText>
          <View style={styles.gap} />
          <AppText
            variant="small"
            color={colors.text}
            numberOfLines={1}
            style={styles.text}
          >
            {cleanTitle}
          </AppText>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      height: 34,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    viewport: {
      flex: 1,
      height: 24,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    track: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
    },
    text: {
      fontWeight: '700',
      flexShrink: 0,
    },
    gap: {
      width: MARQUEE_GAP,
      flexShrink: 0,
    },
  })
);
