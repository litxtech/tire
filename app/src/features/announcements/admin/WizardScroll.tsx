import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type ComponentRef,
  type PropsWithChildren,
  type RefObject,
} from 'react';
import { ScrollView, type ScrollViewInstance, type TextInput } from 'react-native';

import { spacing } from '@/constants/theme';
import { focusScrollDelta } from '@/features/forms/keyboardGeometry';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';

/**
 * Duyuru sihirbazının kaydırma yuvası ve klavye kaldırması.
 *
 * Neden gerekli: AdminPage (Screen'in aksine) bir KeyboardAvoidingView taşımıyor,
 * Android 15 ile pencere edge-to-edge olduğu için app.json'daki
 * softwareKeyboardLayoutMode:"resize" de uygulanmıyor. Sonuçta uzun paragraf
 * alanı klavyenin altında kalıyor ve yazılan görülmüyordu.
 *
 * Çözüm deponun kendi yardımcısı useKeyboardLift ile kurulur: klavye payı içerik
 * yüksekliğine eklenir (son alan her zaman yukarı kaydırılabilir) ve odaklanan
 * alan görünür kenarının altına düşüyorsa kaydırılır. Eski Android'de pencere
 * zaten küçüldüğü için kaldırma 0'dır; çift kayma olmaz.
 */

interface WizardScrollValue {
  /** Odaklanan alanı klavyenin üstüne çeker. */
  reveal: (ref: RefObject<ComponentRef<typeof TextInput> | null>) => void;
}

const NOOP: WizardScrollValue = { reveal: () => undefined };

const WizardScrollContext = createContext<WizardScrollValue>(NOOP);

/** Sağlayıcı yoksa (modal sheet içindeki alanlar) sessizce hiçbir şey yapmaz. */
export function useWizardReveal(): WizardScrollValue['reveal'] {
  return useContext(WizardScrollContext).reveal;
}

/**
 * Odaklanan alan klavye payının altına taşıyorsa kadara kadar kaydırır.
 * Karar saf fonksiyonda (keyboardGeometry) durur, düz node ile test edilir.
 */
function place(args: {
  scroll: ScrollViewInstance;
  offset: number;
  inputTop: number;
  inputHeight: number;
  scrollTop: number;
  scrollHeight: number;
  space: number;
}): void {
  const delta = focusScrollDelta({
    inputTop: args.inputTop,
    inputHeight: args.inputHeight,
    scrollTop: args.scrollTop,
    scrollHeight: args.scrollHeight,
    space: args.space,
    margin: spacing.sm,
    maxDelta: 900,
  });
  if (delta === null) return;
  args.scroll.scrollTo({ y: Math.max(0, args.offset + delta), animated: true });
}

export function WizardScroll({
  children,
  contentContainerStyle,
  style,
}: PropsWithChildren<{
  contentContainerStyle?: ComponentProps<typeof ScrollView>['contentContainerStyle'];
  style?: ComponentProps<typeof ScrollView>['style'];
}>) {
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const offset = useRef(0);
  const focused = useRef<RefObject<ComponentRef<typeof TextInput> | null> | null>(null);
  const { height } = useKeyboardLift();

  const run = useCallback(() => {
    const scroll = scrollRef.current;
    const input = focused.current?.current;
    if (!scroll || !input) return;
    // Yalnızca dikey boyut gerekli: alanın ve kapının pencere koordinatları.
    input.measureInWindow((_x, inputTop, _w, inputHeight) => {
      scroll.measureInWindow((_sx, scrollTop, _sw, scrollHeight) => {
        place({ scroll, offset: offset.current, inputTop, inputHeight, scrollTop, scrollHeight, space: height });
      });
    });
  }, [height]);

  const reveal = useCallback(
    (ref: RefObject<ComponentRef<typeof TextInput> | null>) => {
      focused.current = ref;
      run();
    },
    [run]
  );

  // Odaklanma anında Android klavye yüksekliğini henüz vermemiştir; DidShow ile
  // yükseklik gelince aynı alanı tekrar yerine oturt.
  useEffect(() => {
    if (height > 0) run();
  }, [height, run]);

  const value = useMemo(() => ({ reveal }), [reveal]);

  return (
    <WizardScrollContext.Provider value={value}>
      <ScrollView
        ref={scrollRef}
        style={style}
        contentContainerStyle={[{ paddingBottom: spacing.xxl + height }, contentContainerStyle]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
        }}
      >
        {children}
      </ScrollView>
    </WizardScrollContext.Provider>
  );
}
