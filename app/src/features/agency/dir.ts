import type { ViewStyle } from 'react-native';
import { useI18n } from '@/i18n';

/**
 * Yatay yön yardımcıları.
 *
 * Yoga, `direction: 'rtl'` altında satır sırasını kendi çevirir (RowReverse);
 * fakat `left/right` ve `paddingLeft/paddingRight` gibi fiziksel kenarları
 * aynalamaz. Yoga'nın Style.h dosyasındaki computeLeftEdge, mantıksal
 * Start/End kenarı verilmediği sürece fiziksel Left değerini olduğu gibi
 * kullanır, React Native ise konum için Start/End maruz bırakmaz. Portal bu
 * yüzden akışa göre yer değiştiren her yatay ofseti JS tarafında kurar ve
 * aşağıdaki yardımcı tek kaynak olur.
 *
 * Stil dönüşümü Fabric C++ tarafında (propsConversions.h) platformdan
 * bağımsız yapılır; iOS ve Android aynı sonuç verir. StyleSheetTypes'taki
 * `@platform ios` notu yalnız Android tarafındaki View düzeyi yön ayarı için
 * geçerlidir, Yoga yerleşimini kapatmaz.
 */
export function useDirection() {
  const { isRTL } = useI18n();

  return {
    isRTL,
    /** Akışın başındaki kenar: LTR'de sol, RTL'de sağ. */
    start: (value: number): ViewStyle => (isRTL ? { right: value } : { left: value }),
    /** Akışın sonundaki kenar: LTR'de sağ, RTL'de sol. */
    end: (value: number): ViewStyle => (isRTL ? { left: value } : { right: value }),
    /** Akışın başındaki dolgu. */
    paddingStart: (value: number): ViewStyle =>
      isRTL ? { paddingRight: value } : { paddingLeft: value },
    /** Akışın sonundaki dolgu. */
    paddingEnd: (value: number): ViewStyle =>
      isRTL ? { paddingLeft: value } : { paddingRight: value },
    /** Yönü olan görseli (ok, simge) yatayda aynala. */
    mirror: (scale: number = 1): ViewStyle => (isRTL ? { transform: [{ scaleX: -scale }] } : {}),
  };
}
