import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { AppLanguage } from '@/i18n';
import { languageLocale, useI18n } from '@/i18n';

type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;
type SpeechSubscription = { remove: () => void };

const MAX_TRANSCRIPT_LENGTH = 600;
// Durdurma sonrası nihai sonuç gecikirse elde edilen kısmi metni göndermek için bekleme.
const STOP_FALLBACK_MS = 1_200;

const SPEECH_LOCALES: Partial<Record<AppLanguage, string>> = {
  zh: 'zh-CN',
};

let speechRuntimePromise: Promise<SpeechModule | null> | null = null;

/**
 * Konuşma tanıma yerel modülü tembel yüklenir: modülü henüz içermeyen eski
 * derlemelerde çağrı ekranı çökmesin, yalnızca özellik kullanılamasın.
 */
function loadSpeechModule(): Promise<SpeechModule | null> {
  if (!speechRuntimePromise) {
    speechRuntimePromise = import('expo-speech-recognition')
      .then((mod) => mod.ExpoSpeechRecognitionModule)
      .catch(() => null);
  }
  return speechRuntimePromise;
}

export interface CallSpeechToText {
  listening: boolean;
  busy: boolean;
  /** Dinleme sırasında canlı (kısmi) metin. */
  transcript: string;
  start: () => void;
  stop: () => void;
  toggle: () => void;
  cancel: () => void;
}

interface UseCallSpeechToTextOptions {
  callId: string | null;
  enabled: boolean;
  onSend: (text: string) => void;
}

/**
 * Görüşme içi sohbette sesle yazma: kullanıcı mikrofon düğmesine dokunur,
 * konuşur; tanınan metin otomatik olarak sohbete gönderilir (mevcut çeviri
 * akışından geçer). Mesajlar yine yalnızca LiveKit data kanalına gider.
 */
export function useCallSpeechToText({
  callId,
  enabled,
  onSend,
}: UseCallSpeechToTextOptions): CallSpeechToText {
  const { t, language } = useI18n();
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [transcript, setTranscript] = useState('');

  const enabledRef = useRef(enabled);
  const languageRef = useRef(language);
  const onSendRef = useRef(onSend);
  const tRef = useRef(t);
  const moduleRef = useRef<SpeechModule | null>(null);
  const subsRef = useRef<SpeechSubscription[]>([]);
  const sessionRef = useRef(0);
  const activeRef = useRef(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const sentRef = useRef(false);
  const errorRef = useRef(false);
  const finalTextRef = useRef('');
  const partialTextRef = useRef('');
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    onSendRef.current = onSend;
  }, [onSend]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const clearFallback = useCallback(() => {
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const removeListeners = useCallback(() => {
    for (const sub of subsRef.current) {
      try {
        sub.remove();
      } catch {
        // Dinleyici zaten kaldırılmışsa yoksay.
      }
    }
    subsRef.current = [];
  }, []);

  const sendText = useCallback((raw: string) => {
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TRANSCRIPT_LENGTH);
    if (!text || sentRef.current) return;
    sentRef.current = true;
    setTranscript('');
    if (enabledRef.current) onSendRef.current(text);
  }, []);

  const showError = useCallback((code: string) => {
    let key:
      | 'calls.voicePermission'
      | 'calls.voiceUnavailable'
      | 'calls.voiceError' = 'calls.voiceError';
    if (code === 'not-allowed') key = 'calls.voicePermission';
    else if (
      code === 'service-not-allowed' ||
      code === 'language-not-supported' ||
      code === 'audio-capture' ||
      code === 'interrupted'
    ) {
      key = 'calls.voiceUnavailable';
    }
    Alert.alert(tRef.current('calls.voiceTitle'), tRef.current(key));
  }, []);

  const finishSession = useCallback(() => {
    activeRef.current = false;
    busyRef.current = false;
    setListening(false);
    setBusy(false);
  }, []);

  const cancel = useCallback(() => {
    sessionRef.current += 1;
    clearFallback();
    if (activeRef.current) {
      try {
        moduleRef.current?.abort();
      } catch {
        // Modül yoksa/servis kapalıysa yoksay.
      }
    }
    finishSession();
    setTranscript('');
    removeListeners();
  }, [clearFallback, finishSession, removeListeners]);

  const start = useCallback(() => {
    if (busyRef.current || activeRef.current || !enabledRef.current) return;
    busyRef.current = true;
    setBusy(true);

    void (async () => {
      const module = await loadSpeechModule();
      if (!mountedRef.current) {
        busyRef.current = false;
        return;
      }
      if (!module) {
        busyRef.current = false;
        setBusy(false);
        Alert.alert(tRef.current('calls.voiceTitle'), tRef.current('calls.voiceUnavailable'));
        return;
      }
      moduleRef.current = module;

      try {
        if (!module.isRecognitionAvailable()) {
          busyRef.current = false;
          setBusy(false);
          showError('service-not-allowed');
          return;
        }
        const permission = await module.requestPermissionsAsync();
        if (!mountedRef.current) {
          busyRef.current = false;
          return;
        }
        if (!permission.granted) {
          busyRef.current = false;
          setBusy(false);
          showError('not-allowed');
          return;
        }

        const session = ++sessionRef.current;
        const isCurrent = () => mountedRef.current && sessionRef.current === session;
        removeListeners();
        clearFallback();
        finalTextRef.current = '';
        partialTextRef.current = '';
        sentRef.current = false;
        errorRef.current = false;
        activeRef.current = true;
        setTranscript('');

        const subscriptions: SpeechSubscription[] = [
          module.addListener('result', (event) => {
            if (!isCurrent()) return;
            const text = event.results?.[0]?.transcript ?? '';
            if (!text) return;
            if (event.isFinal) {
              finalTextRef.current = text;
            } else {
              partialTextRef.current = text;
            }
            setTranscript(text);
            // Cümle bitti: metni hemen gönder; servis kapanmayı bekliyorsa durdur.
            if (event.isFinal && !sentRef.current) {
              sendText(text);
              try {
                module.stop();
              } catch {
                // Oturum zaten kapanıyorsa yoksay.
              }
              // 'end' olayı gecikirse oturum takılı kalmasın.
              clearFallback();
              fallbackTimerRef.current = setTimeout(() => {
                fallbackTimerRef.current = null;
                if (!isCurrent() || !activeRef.current) return;
                try {
                  module.abort();
                } catch {
                  // Yoksay.
                }
                finishSession();
                setTranscript('');
              }, 900);
            }
          }),
          module.addListener('error', (event) => {
            if (!isCurrent()) return;
            errorRef.current = true;
            clearFallback();
            finishSession();
            if (event.error === 'aborted') return;
            if (event.error === 'no-speech' || event.error === 'speech-timeout') {
              setTranscript('');
              return;
            }
            showError(event.error);
          }),
          module.addListener('end', () => {
            if (!isCurrent()) return;
            clearFallback();
            finishSession();
            if (!sentRef.current && !errorRef.current) {
              const text = (finalTextRef.current || partialTextRef.current).trim();
              if (text) sendText(text);
            }
            setTranscript('');
          }),
        ];
        subsRef.current = subscriptions;

        const base = languageRef.current;
        const locale =
          SPEECH_LOCALES[base as AppLanguage] ?? languageLocale(base as AppLanguage);
        module.start({
          lang: locale,
          interimResults: true,
          continuous: false,
          maxAlternatives: 1,
          addsPunctuation: true,
          // Çağrı sesi ön planda kalır; tanıma çağrının ses yönlendirmesini bozmaz.
          androidAudioFocus: false,
          iosCategory: {
            category: 'playAndRecord',
            categoryOptions: [
              'mixWithOthers',
              'allowBluetooth',
              'allowBluetoothA2DP',
              'allowAirPlay',
              'defaultToSpeaker',
            ],
            mode: 'videoChat',
          },
          iosTaskHint: 'dictation',
        });
        if (!isCurrent()) return;
        busyRef.current = false;
        setBusy(false);
        setListening(true);
      } catch {
        busyRef.current = false;
        setBusy(false);
        activeRef.current = false;
        removeListeners();
        showError('unknown');
      }
    })();
  }, [clearFallback, finishSession, removeListeners, sendText, showError]);

  const stop = useCallback(() => {
    if (!activeRef.current) return;
    const module = moduleRef.current;
    // Nihai sonuç gönderildiyse yeni oturum başlamadan önce kalan oturumu kapat.
    if (sentRef.current) {
      clearFallback();
      try {
        module?.abort();
      } catch {
        // Yoksay.
      }
      finishSession();
      setTranscript('');
      return;
    }
    if (!module) return;
    try {
      module.stop();
    } catch {
      // Oturum kapanmışsa aşağıdaki zamanlayıcı temizler.
    }
    // Bazı cihazlarda sonuç olayı gecikebilir; elde edilen metni yine de gönder.
    if (finalTextRef.current || partialTextRef.current) {
      clearFallback();
      fallbackTimerRef.current = setTimeout(() => {
        fallbackTimerRef.current = null;
        if (!mountedRef.current || sentRef.current || errorRef.current) return;
        const text = (finalTextRef.current || partialTextRef.current).trim();
        if (text) sendText(text);
        try {
          module.abort();
        } catch {
          // Yoksay.
        }
        finishSession();
        setTranscript('');
      }, STOP_FALLBACK_MS);
    }
  }, [clearFallback, finishSession, sendText]);

  const toggle = useCallback(() => {
    if (activeRef.current) stop();
    else start();
  }, [start, stop]);

  // Çağrı kapandığında veya bileşen kalktığında tanıma oturumu kapatılır.
  useEffect(() => {
    if (enabled) return undefined;
    // Durum sıfırlama bir sonraki göreve bırakılır; efekt içinde eşzamanlı
    // setState çağrısı render döngüsünü tetiklemesin.
    const timer = setTimeout(() => {
      if (enabledRef.current) return;
      cancel();
    }, 0);
    return () => clearTimeout(timer);
  }, [cancel, enabled]);

  useEffect(() => {
    if (!callId) return;
    // Her yeni çağrıda önceki oturumdan kalıntı olmasın.
    sessionRef.current += 1;
    finalTextRef.current = '';
    partialTextRef.current = '';
    sentRef.current = false;
    errorRef.current = false;
  }, [callId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionRef.current += 1;
      clearFallback();
      if (activeRef.current) {
        try {
          moduleRef.current?.abort();
        } catch {
          // Yoksay.
        }
      }
      activeRef.current = false;
      for (const sub of subsRef.current) {
        try {
          sub.remove();
        } catch {
          // Yoksay.
        }
      }
      subsRef.current = [];
    };
  }, [clearFallback]);

  return { listening, busy, transcript, start, stop, toggle, cancel };
}
