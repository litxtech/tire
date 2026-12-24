import { useEffect, useState } from 'react';
import { Animated, Easing, Keyboard, Platform } from 'react-native';
import { spacing } from '@/constants/theme';

/**
 * Android 15 (API 35) ile pencere zorunlu edge-to-edge oldu: windowSoftInputMode
 * adjustResize uygulanmıyor, klavye içeriğin üstüne biniyor. Cihazda doğrulandı —
 * klavye açıkken bile pencere çerçevesi [0,0][1080,2400] kalıyor. Daha eski
 * Android sürümlerinde pencere hâlâ küçüldüğü için elle kaldırma uygulanmamalı,
 * aksi halde panel klavyenin üstüne boşlukla çıkar.
 */
export const NEEDS_MANUAL_LIFT =
  Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 35);

/** Klavye ile giriş kutusu arasında bırakılacak boşluk. */
export const KEYBOARD_GAP = spacing.md;

/**
 * Klavye yüksekliğini Animated değer olarak üretir. Tüketici ya bunu mutlak
 * konumlu bir panelin `bottom`'una (CallChatOverlay) ya da akış içindeki bir
 * boşluğun `height`'ına (mesaj girişi) bağlar; böylece giriş kutusu klavyenin
 * üst kenarının hemen üzerinde durur.
 *
 * `gap` kadar nefes payı eklenir: giriş kutusu klavyeye değmez, hemen üzerinde
 * durur. Dönen `height` da bu payı içerir, çünkü panel yüksekliği hesaplarken
 * gerçek kaldırma miktarı kullanılmalıdır.
 */
export function useKeyboardLift({
  enabled = NEEDS_MANUAL_LIFT,
  gap = KEYBOARD_GAP,
}: {
  enabled?: boolean;
  gap?: number;
} = {}) {
  const [lift] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    // Android yalnızca Did* olaylarını yayınlar; iOS'ta will* klavyeyle senkron gider.
    const shown = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => {
        const raised = event.endCoordinates.height + gap;
        setHeight(raised);
        Animated.timing(lift, {
          toValue: raised,
          duration: Math.max(event.duration ?? 0, 180),
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }).start();
      }
    );
    const hidden = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      (event) => {
        setHeight(0);
        Animated.timing(lift, {
          toValue: 0,
          duration: Math.max(event.duration ?? 0, 160),
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }).start();
      }
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [enabled, gap, lift]);

  return { lift, height };
}
