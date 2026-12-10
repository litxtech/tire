import type { PropsWithChildren } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface ScreenProps extends PropsWithChildren {
  /** İçerik kaydırılabilir olsun mu (uzun sayfalar için). */
  scroll?: boolean;
  /** Yatay iç boşluk uygulanır (varsayılan açık). */
  padded?: boolean;
  /** İçeriği dikey/yatay ortala (boş durum, yükleme ekranları). */
  centered?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Screen({ children, scroll = false, padded = true, centered = false, style }: ScreenProps) {
  const { isRTL } = useI18n();
  const contentStyle: StyleProp<ViewStyle> = [
    {
      flexGrow: 1,
      paddingHorizontal: padded ? spacing.xl : 0,
      direction: isRTL ? 'rtl' : 'ltr',
    },
    centered && { alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    style,
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={contentStyle}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={contentStyle}>{children}</View>
      )}
    </SafeAreaView>
  );
}
