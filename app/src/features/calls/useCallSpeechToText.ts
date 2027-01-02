import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import type { AppLanguage } from '@/i18n';
import { languageLocale, useI18n } from '@/i18n';

type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;
type SpeechSubscription = { remove: () => void };

const MAX_TRANSCRIPT_LENGTH = 600;
// Durdurma sonrası nihai sonuç gecikirse elde edilen kısmi metni göndermek için bekleme.
const STOP_FALLBACK_MS = 1_200;
// Hiç metin gelmeden 'end' olayı da düşerse oturum takılı kalmasın.
const STOP_END_FALLBACK_MS = 2_500;
// Konuşma kesildiğinde nihai sonuç için servis bekleme süresi: 1,5 saniye
// sessizlikten sonra cümle gönderilir ve dinleme devam eder.
const SPEECH_SILENCE_MS = 1_500;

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
  /**
   * Ücretlendirmeden önce ön kontrol: modül, servis ve izin hazır mı.
   * Hazır değilse kullanıcıya nedeni gösterilir ve false döner.
   */
  prepare: () => Promise<boolean>;
  /** Tanımayı başlatır; servis gerçekten başladıysa true döner. `prepared`
   *  true ise prepare() yeniden çağrılmaz (izin modülü zaten hazır). */
  start: (prepared?: boolean) => Promise<boolean>;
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
 * Görüşme içi sohbette sesle yazma: kullanıcı mikrofon düğmesine bir kez
 * dokunur; konuşma kesildiğinde (~1,5 sn sessizlik) cümle otomatik gönderilir
 * ve dinleme kesintisiz devam eder. Durdurmak için düğmeye tekrar basılır.
 * Tanınan metin mevcut sohbet gönderim/çeviri akışından geçer.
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

  // Çağrı ekranı açılırken modülü önden yükle: ilk dokunuşta paket indirme
  // gecikmesi yaşanmasın (eski derlemelerde sessizce null kalır).
  useEffect(() => {
    if (enabled) void loadSpeechModule();
  }, [enabled]);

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

  // Kesintisiz modda her nihai sonuç ayrı bir cümledir: gönder, parçayı
  // temizle, dinleme devam etsin. Aynı cümle tekrar edilirse yoksayılır.
  const sendText = useCallback((raw: string) => {
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TRANSCRIPT_LENGTH);
    if (!text) return;
    finalTextRef.current = '';
    partialTextRef.current = '';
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

  const prepare = useCallback(async (): Promise<boolean> => {
    const module = await loadSpeechModule();
    if (!mountedRef.current) return false;
    if (!module) {
      Alert.alert(tRef.current('calls.voiceTitle'), tRef.current('calls.voiceUnavailable'));
      return false;
    }
    moduleRef.current = module;
    try {
      if (!module.isRecognitionAvailable()) {
        showError('service-not-allowed');
        return false;
      }
      const permission = await module.requestPermissionsAsync();
      if (!mountedRef.current) return false;
      if (!permission.granted) {
        showError('not-allowed');
        return false;
      }
      return true;
    } catch {
      if (mountedRef.current) showError('unknown');
      return false;
    }
  }, [showError]);

  const start = useCallback((prepared = false): Promise<boolean> => {
    if (busyRef.current || activeRef.current || !enabledRef.current) {
      return Promise.resolve(false);
    }
    busyRef.current = true;
    setBusy(true);

    return (async () => {
      const ready = prepared ? true : await prepare();
      const module = moduleRef.current;
      if (!mountedRef.current || !ready || !module) {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
        return false;
      }

      try {
        const session = ++sessionRef.current;
        const isCurrent = () => mountedRef.current && sessionRef.current === session;
        removeListeners();
        clearFallback();
        finalTextRef.current = '';
        partialTextRef.current = '';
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
              // Cümle bitti: metni gönder. Kesintisiz modda servis kapanmaz,
              // kullanıcı dinlemeye devam eder; eski sürümlerde oturumu kapat.
              sendText(text);
              if (!continuous) {
                try {
                  module.stop();
                } catch {
                  // Oturum zaten kapanıyorsa yoksay.
                }
              }
            } else {
              partialTextRef.current = text;
              setTranscript(text);
            }
          }),
          module.addListener('error', (event) => {
            if (!isCurrent()) return;
            // Sessiz kalınca / durdurunca gelen 'no-speech' ve 'speech-timeout'
            // hata değildir; kullanıcıya geç gelen "çevrilemedi" uyarısı gösterme.
            // Elde kısmi metin varsa yine de gönder.
            if (
              event.error === 'aborted' ||
              event.error === 'no-speech' ||
              event.error === 'speech-timeout'
            ) {
              clearFallback();
              finishSession();
              setTranscript('');
              if (event.error !== 'aborted') {
                const text = (finalTextRef.current || partialTextRef.current).trim();
                if (text) sendText(text);
              }
              return;
            }
            errorRef.current = true;
            clearFallback();
            finishSession();
            setTranscript('');
            showError(event.error);
          }),
          module.addListener('end', () => {
            if (!isCurrent()) return;
            clearFallback();
            finishSession();
            if (!errorRef.current) {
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
        // Kesintisiz tanıma Android 13+ çalışır; daha eski sürümler eski
        // (cümle sonunda kapanan) davranışa döner.
        const continuous = Platform.OS !== 'android' || Number(Platform.Version) >= 33;
        module.start({
          lang: locale,
          interimResults: true,
          continuous,
          maxAlternatives: 1,
          addsPunctuation: true,
          // Android'de cümle sonu sessizliği 1,5 sn: konuşma bitince nihai
          // sonuç hemen gelir, mesaj hızlıca gönderilir ve dinleme sürer.
          androidIntentOptions: continuous
            ? {
                EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: SPEECH_SILENCE_MS,
                EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 500,
              }
            : undefined,
          // Çağrı sesi ön planda kalır; tanıma çağrının ses yönlendirmesini bozmaz.
          androidAudioFocus: false,
          // iOS: kategori/mod/opsiyonlar LiveKit'in görüşme ses oturumuyla
          // birebir aynı tutulur (playAndRecord + videoChat; mixWithOthers yok).
          // Farklı bir kombinasyon AVAudioSession'ı yeniden yapılandırıp
          // kategori değişikliği üretir ve çalışan görüşmenin ses/yakalama
          // düzenini sarsabilir. Aynı ayar verilince çağrının oturumu korunur.
          iosCategory: {
            category: 'playAndRecord',
            categoryOptions: [
              'allowBluetooth',
              'allowBluetoothA2DP',
              'allowAirPlay',
              'defaultToSpeaker',
            ],
            mode: 'videoChat',
          },
          iosTaskHint: 'dictation',
        });
        if (!isCurrent()) return false;
        busyRef.current = false;
        setBusy(false);
        setListening(true);
        return true;
      } catch {
        busyRef.current = false;
        setBusy(false);
        activeRef.current = false;
        removeListeners();
        showError('unknown');
        return false;
      }
    })();
  }, [clearFallback, finishSession, prepare, removeListeners, sendText, showError]);

  const stop = useCallback(() => {
    if (!activeRef.current) return;
    const module = moduleRef.current;
    const session = sessionRef.current;
    // Gönderilmiş parça yoksa doğrudan kapat; varsa nihai sonuç için kısa bekle.
    if (!finalTextRef.current && !partialTextRef.current) {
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
    // Hiç metin yoksa da 'end' gecikirse oturum takılı kalmasın.
    const waitMs =
      finalTextRef.current || partialTextRef.current ? STOP_FALLBACK_MS : STOP_END_FALLBACK_MS;
    clearFallback();
    fallbackTimerRef.current = setTimeout(() => {
      fallbackTimerRef.current = null;
      if (
        !mountedRef.current ||
        sessionRef.current !== session ||
        errorRef.current
      ) {
        return;
      }
      const text = (finalTextRef.current || partialTextRef.current).trim();
      if (text) sendText(text);
      try {
        module.abort();
      } catch {
        // Yoksay.
      }
      finishSession();
      setTranscript('');
    }, waitMs);
  }, [clearFallback, finishSession, sendText]);

  const toggle = useCallback(() => {
    if (activeRef.current) stop();
    else void start();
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

  return { listening, busy, transcript, prepare, start, stop, toggle, cancel };
}
