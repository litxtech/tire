import type { ComponentProps, PropsWithChildren, ReactNode, RefObject } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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
  /**
   * Kaydırmayla klavye kapatma biçimi. Uzun formlarda 'none' verilir: odaklanan
   * alan artık kendiliğinden klavyenin üstüne taşındığı için, kullanıcı sayfayı
   * oynatmaya çalışırken klavyenin kapanması yazmayı yarıda kesiyordu.
   */
  keyboardDismissMode?: ComponentProps<typeof ScrollView>['keyboardDismissMode'];
  /** Güvenli alan kenarları; varsayılan yalnızca üst. */
  edges?: Edge[];
  /**
   * Kaydırma alanının üstünde sabit kalan içerik (ör. geri başlığı ve
   * kaydırmadan etkilenmeyen karakter önizlemesi). Yatay iç boşluk `padded`
   * değerine göre uygulanır ve RTL yönü korunur.
   */
  pinned?: ReactNode;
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
  keyboardDismissMode = 'on-drag',
  edges = ['top'],
  pinned,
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
      {/* Android'de pencere adjustResize ile kendisi küçülüyor; buradaki padding
          davranışı klavyede içeriği iki kez kaydırıp titremeye yol açıyordu. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {pinned ? (
          <View
            style={{
              paddingHorizontal: padded ? spacing.xl : 0,
              direction: isRTL ? 'rtl' : 'ltr',
            }}
          >
            {pinned}
          </View>
        ) : null}
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={contentStyle}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={keyboardDismissMode}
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
