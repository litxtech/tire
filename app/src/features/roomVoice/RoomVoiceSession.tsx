import { usePathname, useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { Animated, BackHandler, StyleSheet } from 'react-native';
import { RoomVoiceLounge, type RoomVoiceMode } from './RoomVoiceLounge';

/**
 * Uygulama genelinde tek bir sesli sohbet oturumu tutar.
 *
 * Tam ekran salon rotası yalnızca bu oturumu açar; bağlantı (LiveKit +
 * AudioSession) sağlayıcıda yaşar. Kullanıcı kartı küçültüp gizlediğinde
 * bağlantı ve ses devam eder, ekranda yalnızca mandal (latch) kalır.
 *
 * Tam ekran görünüm sağlayıcının kök katmanındaki portaldır; `/rooms/voice/[id]`
 * rotası yalnızca yığın çapasıdır (animasyonsuz açılır/kapanır). Çıkışta önce
 * rota geri alınır, salon katmanı sohbetin üzerinden kısa bir solmayla çekilir:
 * böylece boş rota zemini hiçbir zaman görünmez ve çıkış gecikmesiz olur.
 */
export interface RoomVoiceSession {
  conversationId: string;
  title: string | null;
}

export type RoomVoiceUiMode = RoomVoiceMode;

interface RoomVoiceSessionContextValue {
  session: RoomVoiceSession | null;
  mode: RoomVoiceUiMode;
  openSession: (conversationId: string, title?: string | null) => void;
  /** Oturumu açar ve tam ekran salon rotasını aynı anda iter (şerit/çubuk). */
  openFull: (conversationId: string, title?: string | null) => void;
  /** Salon rotası açmadan, bağlantıyı arka planda başlatır (ana sayfa çubuğu). */
  startCompact: (conversationId: string, title?: string | null) => void;
  minimize: () => void;
  expand: () => void;
  endSession: () => void;
}

const RoomVoiceSessionContext = createContext<RoomVoiceSessionContextValue | null>(null);

/** Çıkışta salon katmanının sohbetin üzerinden çekilme süresi. */
const EXIT_FADE_MS = 150;

export function useRoomVoiceSession(): RoomVoiceSessionContextValue {
  const value = useContext(RoomVoiceSessionContext);
  if (!value) throw new Error('useRoomVoiceSession must be used within RoomVoiceSessionProvider');
  return value;
}

export function RoomVoiceSessionProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<RoomVoiceSession | null>(null);
  const [mode, setMode] = useState<RoomVoiceUiMode>('full');
  const [ending, setEnding] = useState(false);
  const onVoiceRoute = pathname.startsWith('/rooms/voice/');
  const [portalOpacity] = useState(() => new Animated.Value(1));
  const exitInFlightRef = useRef(false);
  const exitFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endingSessionIdRef = useRef<string | null>(null);

  const leaveVoiceRoute = useCallback(() => {
    if (!onVoiceRoute) return;
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, [onVoiceRoute, router]);

  const openSession = useCallback((conversationId: string, title?: string | null) => {
    setSession((current) => {
      if (current && current.conversationId === conversationId) {
        const nextTitle = title ?? current.title;
        return nextTitle === current.title ? current : { conversationId, title: nextTitle };
      }
      return { conversationId, title: title ?? null };
    });
    setMode('full');
  }, []);

  const openFull = useCallback(
    (conversationId: string, title?: string | null) => {
      // Oturum rotayla aynı çizimde açılır: rota anında değiştiği için arada
      // boş bir kare (beyaz ekran) görünmez, salon doğrudan ekrana gelir.
      openSession(conversationId, title);
      if (onVoiceRoute) return;
      router.push({
        pathname: '/rooms/voice/[id]',
        params: { id: conversationId, title: title ?? '' },
      });
    },
    [onVoiceRoute, openSession, router]
  );

  const startCompact = useCallback((conversationId: string, title?: string | null) => {
    setSession((current) =>
      current && current.conversationId === conversationId
        ? { conversationId, title: title ?? current.title }
        : { conversationId, title: title ?? null }
    );
    setMode('compact');
  }, []);

  const minimize = useCallback(() => {
    setMode('mini');
    leaveVoiceRoute();
  }, [leaveVoiceRoute]);

  const expand = useCallback(() => {
    if (!session) return;
    setMode('full');
    if (!onVoiceRoute) {
      router.push({
        pathname: '/rooms/voice/[id]',
        params: { id: session.conversationId, title: session.title ?? '' },
      });
    }
  }, [onVoiceRoute, router, session]);

  const completeExit = useCallback(() => {
    if (!exitInFlightRef.current) return;
    exitInFlightRef.current = false;
    const leavingId = endingSessionIdRef.current;
    endingSessionIdRef.current = null;
    if (exitFallbackRef.current) {
      clearTimeout(exitFallbackRef.current);
      exitFallbackRef.current = null;
    }
    portalOpacity.stopAnimation();
    portalOpacity.setValue(1);
    setEnding(false);
    // Çıkış sürerken başka bir oturum açıldıysa ona dokunma.
    setSession((current) => (current && current.conversationId === leavingId ? null : current));
    setMode('full');
  }, [portalOpacity]);

  const endSession = useCallback(() => {
    if (exitInFlightRef.current) return;
    if (session && mode === 'full' && onVoiceRoute) {
      exitInFlightRef.current = true;
      endingSessionIdRef.current = session.conversationId;
      setEnding(true);
      // Önce yığın geri alınır (rota animasyonsuz): altta sohbet ekranı hazır
      // bekler. Salon katmanı opak kalarak kısa bir solmayla çekilir.
      leaveVoiceRoute();
      portalOpacity.stopAnimation();
      portalOpacity.setValue(1);
      Animated.timing(portalOpacity, {
        toValue: 0,
        duration: EXIT_FADE_MS,
        useNativeDriver: true,
      }).start(() => completeExit());
      // Animasyon geri çağrısı gelmezse (ör. uygulama arka plana düşerse) kapı kapanır.
      exitFallbackRef.current = setTimeout(() => {
        completeExit();
      }, EXIT_FADE_MS + 250);
      return;
    }
    // Baloncuk/çubuk kapanışı veya açık rota yoksa anında temizlenir.
    setEnding(false);
    setSession(null);
    setMode('full');
    leaveVoiceRoute();
  }, [completeExit, leaveVoiceRoute, mode, onVoiceRoute, portalOpacity, session]);

  useEffect(
    () => () => {
      if (exitFallbackRef.current) clearTimeout(exitFallbackRef.current);
    },
    []
  );

  // Tam ekran sesli sohbette donanım geri tuşu oturumu kapatmaz; kartı küçültür.
  useEffect(() => {
    if (!session || mode !== 'full') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (exitInFlightRef.current) return true;
      minimize();
      return true;
    });
    return () => sub.remove();
  }, [minimize, mode, session]);

  const value = useMemo<RoomVoiceSessionContextValue>(
    () => ({
      session,
      mode,
      openSession,
      openFull,
      startCompact,
      minimize,
      expand,
      endSession,
    }),
    [endSession, expand, minimize, mode, openFull, openSession, session, startCompact]
  );

  return (
    <RoomVoiceSessionContext.Provider value={value}>
      {children}
      {session ? (
        <Animated.View
          pointerEvents={ending ? 'none' : 'box-none'}
          style={[styles.portal, { opacity: portalOpacity }]}
        >
          <RoomVoiceLounge
            key={session.conversationId}
            conversationId={session.conversationId}
            title={session.title}
            mode={mode}
            onMinimize={minimize}
            onExpand={expand}
            onLeave={endSession}
          />
        </Animated.View>
      ) : null}
    </RoomVoiceSessionContext.Provider>
  );
}

const styles = StyleSheet.create({
  portal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
  },
});
