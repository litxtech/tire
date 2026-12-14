import type { ComponentProps, PropsWithChildren, RefObject } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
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
  /** Kaydırma konumunu programatik yönetmek için dış ref. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Kaydırma olayı; kapaklı ekranlarda durum çubuğu rengini eşlemek için. */
  onScroll?: ComponentProps<typeof ScrollView>['onScroll'];
  /** Kaydırma olayı sıklığı (ms). */
  scrollEventThrottle?: number;
  /** Güvenli alan kenarları; varsayılan yalnızca üst. */
  edges?: Edge[];
}

export function Screen({
  children,
  scroll = false,
  padded = true,
  centered = false,
  style,
  scrollRef,
  onScroll,
  scrollEventThrottle = 16,
  edges = ['top'],
}: ScreenProps) {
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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={edges}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
      >
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={contentStyle}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onScroll={onScroll}
            scrollEventThrottle={scrollEventThrottle}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={contentStyle}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
