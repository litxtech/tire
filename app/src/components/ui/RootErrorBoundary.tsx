import type { ErrorBoundaryProps } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';

/**
 * Kök hata yakalayıcı: herhangi bir ekran veya sağlayıcı çizim sırasında
 * beklenmedik bir hata fırlatırsa uygulamanın kapanması yerine bu güvenli ekran
 * gösterilir ve kullanıcı ekranı yeniden deneyebilir.
 *
 * Bilinçli olarak hiçbir uygulama bağlamına (i18n, tema, auth, router) bağlı
 * değildir; çünkü hata kök sağlayıcıların kendisinden de kaynaklanabilir ve bu
 * durumda sağlayıcılar ağacın dışında kalmış olur. Bu yüzden yalnızca React
 * Native'in temel bileşenleri ve sabit tema renkleri kullanılır.
 */
export function RootErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl }}>
        <Text
          style={{
            color: colors.text,
            fontSize: 22,
            fontWeight: '700',
            marginBottom: spacing.sm,
          }}
        >
          Bir şeyler ters gitti
        </Text>
        <Text
          style={{
            color: colors.muted,
            fontSize: 15,
            lineHeight: 22,
            marginBottom: spacing.lg,
          }}
        >
          Beklenmeyen bir hata oluştu. Aşağıdaki düğmeyle ekranı yeniden
          yükleyebilirsin.
        </Text>
        {__DEV__ ? (
          <Text
            selectable
            style={{
              color: colors.danger,
              fontSize: 12,
              lineHeight: 17,
              marginBottom: spacing.lg,
            }}
          >
            {error?.message || String(error)}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            try {
              void retry();
            } catch {
              // Yeniden deneme sırasında oluşan hata yoksayılır; ekran yerinde kalır.
            }
          }}
          style={({ pressed }) => ({
            alignSelf: 'flex-start',
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.md,
            borderRadius: radius.full,
            backgroundColor: colors.accent,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 15 }}>
            Tekrar dene
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
