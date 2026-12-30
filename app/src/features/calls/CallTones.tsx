import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { useCall } from './CallContext';
import {
  dismissNativeRingingCall,
  getNativeRingingCallId,
  getSilencedCallToneId,
  nudgeCallTone,
  playCallTone,
  stopCallTones,
  subscribeCallToneSilence,
  type CallToneKind,
} from './callToneEngine';
import { useCallPreferences } from './preferences';

/** Android native tam ekran zil bildiriminin durumu bu sıklıkla sorgulanır. */
const NATIVE_POLL_MS = 400;
/**
 * Uygulama öne gelince MainActivity native bildirimi (ve sesini) kapatır; JS
 * zili hemen başlarsa iki sesin kuyruğu çakışır. Kısa boşluktan sonra devralır.
 */
const NATIVE_HANDOVER_MS = 700;
/**
 * Android'de uygulama arka plandayken gelen arama bildirimi SigoFirebase
 * MessagingService'te native olarak çalınır. JS zili bu süre boyunca bekler;
 * native bildirim gelmezse (izin yok, push gecikti) çağrı yine de sessiz kalmasın
 * diye süre sonunda JS zili başlar.
 */
const BACKGROUND_NATIVE_GRACE_MS = 1100;

function subscribeAppState(onChange: () => void): () => void {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}

function readAppState(): string {
  return AppState.currentState ?? 'unknown';
}

/**
 * Gelen çağrıda zil sesi, giden çağrıda geri arama sesi çalar.
 *
 * Gelen zil sesi uygulama arka plana alınsa da devam eder (iOS arka plan ses
 * modu, Android'de native tam ekran bildirimi veya JS oynatıcı). Zil yalnızca:
 *  - kullanıcı Cevapla/Reddet'e bastığında (`silenceCallTone`),
 *  - çağrı sonlandığında,
 *  - rahatsız etme açıkken / bekleyen çevrimdışı çağrıda kesilir.
 * Giden çağrı geri arama sesi yalnızca uygulama öndeyken duyulur.
 */
export function CallTones() {
  const { call, phase, waitingOffline } = useCall();
  const { prefs } = useCallPreferences();
  const appActive = useSyncExternalStore(subscribeAppState, readAppState) === 'active';
  const silencedCallId = useSyncExternalStore(subscribeCallToneSilence, getSilencedCallToneId);

  const isAndroid = Platform.OS === 'android';
  const callId = call?.id ?? null;
  const callStatus = call?.status ?? null;
  const incomingRinging = callStatus === 'ringing' && phase === 'incoming';

  // Android'de native tam ekran bildirimi bu çağrı için hâlâ çalıyor mu?
  const [nativeRingingId, setNativeRingingId] = useState<string | null>(null);
  // Native zilden JS ziline devir teslim penceresi (çağrı kimliği).
  const [handoverCallId, setHandoverCallId] = useState<string | null>(null);
  // Arka planda native bildirimi bekleme süresi dolan çağrı.
  const [backgroundReadyCallId, setBackgroundReadyCallId] = useState<string | null>(null);

  const silenced = !!callId && silencedCallId === callId;

  const tone: CallToneKind | null =
    callStatus === 'ringing' && !prefs.dnd && !waitingOffline && !silenced
      ? phase === 'incoming' && prefs.ringtone
        ? 'ringtone'
        : phase === 'outgoing' && prefs.ringback
          ? 'ringback'
          : null
      : null;

  // Native bildirim durumunu yokla (yalnızca Android + gelen çalan çağrı).
  useEffect(() => {
    if (!isAndroid) return;
    setNativeRingingId(null);
    if (!incomingRinging) return;
    let active = true;
    const check = () => {
      void getNativeRingingCallId()
        .then((id) => {
          if (active) setNativeRingingId(id);
        })
        .catch(() => undefined);
    };
    check();
    const timer = setInterval(check, NATIVE_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [callId, incomingRinging, isAndroid]);

  // Native zil kapanınca (uygulama öne geldi) JS zili kısa devir teslim
  // boşluğundan sonra devralır; kullanıcı zaten butona bastıysa devralmaz.
  const previousNativeRef = useRef<string | null>(null);
  useEffect(() => {
    const previous = previousNativeRef.current;
    previousNativeRef.current = nativeRingingId;
    if (!callId) return;
    if (
      previous === callId &&
      nativeRingingId === null &&
      incomingRinging &&
      !silenced
    ) {
      setHandoverCallId(callId);
      const timer = setTimeout(() => {
        setHandoverCallId((current) => (current === callId ? null : current));
      }, NATIVE_HANDOVER_MS);
      return () => clearTimeout(timer);
    }
  }, [nativeRingingId, callId, incomingRinging, silenced]);

  const nativeRingingThisCall = isAndroid && !!callId && nativeRingingId === callId;
  const inHandover = isAndroid && !!callId && handoverCallId === callId;
  const waitingForNative =
    isAndroid &&
    incomingRinging &&
    !appActive &&
    !!callId &&
    backgroundReadyCallId !== callId &&
    !nativeRingingThisCall;

  // Arka planda native bildirim için tanınan süre; dolunca JS zili başlar.
  useEffect(() => {
    if (!waitingForNative || !callId) return;
    const timer = setTimeout(() => {
      setBackgroundReadyCallId(callId);
    }, BACKGROUND_NATIVE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [waitingForNative, callId]);

  // Susturulan çağrının native bildirimi de tepside kalmasın.
  useEffect(() => {
    if (!isAndroid || !silenced || !callId) return;
    void dismissNativeRingingCall(callId);
  }, [isAndroid, silenced, callId]);

  // Çağrı çalmayı bıraktığında (başka cihazda cevaplandı/reddedildi/iptal
  // edildi) native tam ekran zili hemen kapansın. Uygulama süreci arka planda
  // canlıyken Realtime güncellemesi bu etkiyi tetikler.
  const lastRingingRef = useRef<{ id: string; status: string } | null>(null);
  useEffect(() => {
    const previous = lastRingingRef.current;
    lastRingingRef.current = callId && callStatus ? { id: callId, status: callStatus } : null;
    if (!isAndroid || !previous || previous.status !== 'ringing') return;
    if (!callId || callId !== previous.id || callStatus !== 'ringing') {
      void dismissNativeRingingCall(previous.id);
    }
  }, [callId, callStatus, isAndroid]);

  const activeTone: CallToneKind | null =
    tone === 'ringtone'
      ? isAndroid && (nativeRingingThisCall || inHandover || waitingForNative)
        ? null
        : tone
      : tone === 'ringback'
        ? appActive
          ? tone
          : null
        : null;

  useEffect(() => {
    if (!activeTone) {
      stopCallTones();
      return;
    }
    void playCallTone(activeTone);
    // Ses odağı kaybı/kesinti döngüyü duraklatırsa izleyen tur yeniden başlatır.
    const timer = setInterval(() => nudgeCallTone(activeTone), 1000);
    return () => {
      clearInterval(timer);
      stopCallTones();
    };
  }, [activeTone]);

  return null;
}
