import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';
import { spacing } from '@/constants/theme';
import { KEYBOARD_GAP } from '@/features/messages/useKeyboardLift';
import { focusScrollDelta } from './keyboardGeometry';

/**
 * Form ekranları için klavye farkındalıklı kaydırma.
 *
 * Sorun: alan klavyenin altında kalıyordu; kullanıcı yazdığını göremiyor, içeriği
 * oynatmaya çalışırken de klavye kapanıyordu. Ekranlar bu hook'u Screen'e bağlar
 * (scrollRef + onScroll + style), alanlar ise odaklanma anında `reveal(node)`
 * çağırır.
 *
 * Platform farkı (useKeyboardLift'te cihazla doğrulanmış ölçümün aynısı):
 *   • iOS         → Screen'in KeyboardAvoidingView'ı padding veriyor, kaydırma
 *                   kapısının pencere yüksekliği klavye kadar küçülüyor. Fazladan
 *                   pay gerekmez; yalnızca klavye yerleştikten sonra ölçümü
 *                   tekrarlamak yeterli.
 *   • Android <15 → softwareKeyboardLayoutMode:"resize" pencereyi küçültüyor; kapı
 *                   yine kendiliğinden kısalır.
 *   • Android 15+ → edge-to-edge yüzünden resize uygulanmıyor, klavye içeriğin
 *                   üstüne biniyor. Burada kapı kısalmadığı için hem içerik altına
 *                   klavye payı eklenir hem de delta bu paya göre hesaplanır.
 */

/** Android 15 (API 35) ve üstünde klavye pencereyi küçültmüyor. */
const MANUAL_LIFT = Platform.OS === 'android' && Number(Platform.Version) >= 35;

/** Tek seferde en fazla bu kadar kaydırılır; üstü yanlış kapta ölçüm yapıldığına yorulur. */
const MAX_DELTA = 900;

/**
 * Ölçülebilir alan kapağı. View ve TextInput örnekleri bunu karşılar; tip
 * yapısal tutuldu ki hook React Native örnek sınıflarına bağlanmasın.
 */
export interface RevealNode {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void
  ) => void;
}

export interface KeyboardReveal {
  /** Screen'in `scrollRef`'i. */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** Screen'in `onScroll`'u; mevcut kaydırma konumunu izler. */
  onScroll: ComponentProps<typeof ScrollView>['onScroll'];
  /** Screen'in `style`'ı; Android 15'te klavye payını içerik altına ekler. */
  contentStyle: ViewStyle | undefined;
  /** Odaklanan alanı klavyenin üstüne çeker. */
  reveal: (node: RevealNode | null) => void;
}

export function useKeyboardReveal(gap: number = KEYBOARD_GAP): KeyboardReveal {
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const offset = useRef(0);
  const target = useRef<RevealNode | null>(null);
  /** Klavyenin kapıyı işgal eden payı; yalnız Android 15'te sıfırdan farklı. */
  const space = useRef(0);
  const [lift, setLift] = useState(0);

  const run = useCallback(() => {
    const scroll = scrollRef.current;
    const node = target.current;
    if (!scroll || !node) return;
    // Yalnızca dikey boyut gerekli: alanın ve kapının pencere koordinatları.
    node.measureInWindow((_x, inputTop, _w, inputHeight) => {
      scroll.measureInWindow((_sx, scrollTop, _sw, scrollHeight) => {
        const delta = focusScrollDelta({
          inputTop,
          inputHeight,
          scrollTop,
          scrollHeight,
          space: space.current,
          margin: spacing.sm,
          maxDelta: MAX_DELTA,
        });
        if (delta === null) return;
        scroll.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
      });
    });
  }, []);

  useEffect(() => {
    // Android yalnız Did* olaylarını yayınlar; iOS'ta da Did* klavye animasyonu
    // bittikten sonra gelir, yani ölçüm için doğru andır.
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      const raised = MANUAL_LIFT ? (event.endCoordinates?.height ?? 0) + gap : 0;
      space.current = raised;
      if (MANUAL_LIFT) setLift(raised);
      run();
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      space.current = 0;
      setLift(0);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [gap, run]);

  const reveal = useCallback(
    (node: RevealNode | null) => {
      if (node) target.current = node;
      run();
    },
    [run]
  );

  const onScroll = useCallback<NonNullable<ComponentProps<typeof ScrollView>['onScroll']>>(
    (event) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    []
  );

  return {
    scrollRef,
    onScroll,
    contentStyle: lift > 0 ? { paddingBottom: lift } : undefined,
    reveal,
  };
}
