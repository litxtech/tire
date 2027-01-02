import { useEffect, type ComponentRef, type PropsWithChildren, type Ref } from 'react';
import { Animated, Keyboard, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from '@/components/ui/AppText';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { useI18n } from '@/i18n';

interface BottomSheetProps extends PropsWithChildren {
  visible: boolean;
  title?: string;
  onClose: () => void;
  /** iOS: modal kapanış animasyonu tamamen bitince tetiklenir (picker sunumu için). */
  onDismiss?: () => void;
  /**
   * İçeriği, klavye payı düştükten sonra kalan alığa sığdırabilen bir kaydırma
   * kapağına alır. Yalnızca giriş alanı olan sheet'ler için: liste sheet'lerinde
   * kaydırıcı zaten kendi yüksekliğini yönetiyor, ikisini üst üste bindirmek
   * iç kapağın ölçüsünü bozar.
   */
  scrollable?: boolean;
  /**
   * `scrollable` ile birlikte kullanılır: çağıran ekran, alt satıra inen bir
   * alana odaklanıldığında kapağı kendisi kaydırabilsin diye iç kaydırıcının
   * ref'ini ister. Ekranlardaki `scrollRef` + `scrollToEnd` alışının aynısıdır;
   * kaldırma tek başına ekranı küçük cihazlarda alanı yine görünür kılmıyor.
   */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /**
   * Panel kapanınca klavyeyi indir (varsayılan true). Bir seçenek paneli
   * kapanırken giriş alanına odak verilecekse false geçilir; aksi hâlde
   * kapanış effect'indeki `Keyboard.dismiss()` taze odağı hemen öldürüp
   * bestecinin açılıp kapanmasına (önce küçülüp sonra büyümesine) yol açar.
   */
  dismissKeyboardOnHide?: boolean;
  /**
   * Panel klavyeyle birlikte yukarı kaysın mı? İçinde giriş alanı olmayan
   * seçenek/menü panellerinde kapatılır: mesaj balonuna uzun basınca Modal
   * açılırken klavye kendiliğinden kapanabiliyor; lift animasyonu ile aynı
   * anda çalışınca kart açılışta titriyordu. Bu tür panellerde klavye zaten
   * kapatılır, kart sabit yükseklikte açılır.
   */
  keyboardAware?: boolean;
}

/** Tutamaç, başlık ve dikey boşluklar için ayrılan sabit pay. */
const SHEET_CHROME = 120;

/**
 * Alt panel. Kaldırma, ekranı yeniden boyutlandırmak yerine panelin kendisine
 * uygulanır: `useKeyboardLift` Android 15+ ve iOS'ta klavye yüksekliğini
 * (nefes payı dahil) verir, pencere zaten küçülen eski Android sürümlerinde
 * sıfır döner — böylece çift kalkma olmaz.
 */
export function BottomSheet({
  visible,
  title,
  onClose,
  onDismiss,
  scrollable = false,
  scrollRef,
  dismissKeyboardOnHide = true,
  keyboardAware = true,
  children,
}: BottomSheetProps) {
  const { lift, height: keyboardHeight } = useKeyboardLift({
    enabled: keyboardAware,
    nativeDriver: true,
  });
  const { height: windowHeight } = useWindowDimensions();
  const { t } = useI18n();

  useEffect(() => {
    // Sheet kapanırken klavye de indirilir: keyboardDidHide böylece kesin olarak
    // çalışır, kaldırma sıfıra döner ve alt ekran klavye hâlâ açıkmış gibi boş
    // bir alt payla açılmaz. Odak devri yapan panellerde (yanıt seçimi) bu
    // davranış kapatılır; yoksa yeni odak anında düşürülür.
    if (!visible && dismissKeyboardOnHide) Keyboard.dismiss();
  }, [visible, dismissKeyboardOnHide]);

  function dismiss() {
    Keyboard.dismiss();
    onClose();
  }

  const bodyMaxHeight = Math.max(160, windowHeight - keyboardHeight - SHEET_CHROME);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss} onDismiss={onDismiss}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17,20,24,0.35)' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={dismiss}
          style={{ flex: 1 }}
        />
        <Animated.View
          style={{
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.lg,
            paddingBottom: spacing.xxl,
            gap: spacing.xs,
            ...(keyboardAware
              ? {
                  transform: [
                    { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) },
                  ],
                }
              : null),
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 36,
              height: 4,
              borderRadius: radius.full,
              backgroundColor: colors.borderStrong,
              marginBottom: spacing.sm,
            }}
          />
          {title ? (
            <AppText variant="heading" style={{ marginBottom: spacing.xs }}>
              {title}
            </AppText>
          ) : null}
          {scrollable ? (
            <ScrollView
              ref={scrollRef}
              style={{ flexShrink: 1, maxHeight: bodyMaxHeight }}
              contentContainerStyle={{ gap: spacing.xs }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}
