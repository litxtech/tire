import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type * as ExpoAudio from 'expo-audio';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { loadAudioRuntime } from '../audioRuntime';
import {
  beginManualAudioPlayback,
  notifyAudioFinished,
  registerAudioPlayback,
  unregisterAudioPlayback,
  type AudioPlaybackHandle,
} from '../audioPlaybackBus';
import { formatMediaDuration } from '../utils';

/** WhatsApp tarzı ses dalgası: sabit ama organik görünen çubuk yükseklikleri. */
const WAVEFORM = [
  7, 13, 18, 10, 22, 15, 9, 19, 24, 13, 8, 17, 12, 21, 11, 16, 8, 20, 13, 18, 9, 15, 11,
  19, 14, 22, 10, 17, 12, 20, 9, 15,
];

interface AudioMessagePlayerProps {
  url: string;
  durationMs: number | null;
  isOwn: boolean;
  /** Kararlı mesaj anahtarı (clientId veya id): oynatma zinciri bununla eşleşir. */
  messageId: string;
  /** Hemen sonraki ardışık sesli mesajın anahtarı; yoksa zincir burada biter. */
  nextMessageId?: string | null;
}

/**
 * Balon içindeki modern WhatsApp tarzı sesli mesaj kartı: yuvarlak
 * oynat/duraklat düğmesi, ilerledikçe dolan dalga formu ve kartın altında her
 * zaman görünen toplam süre (dk:sn). Doğal bitişte ardışık sonraki sesi
 * yalnızca bir kez otomatik başlatır.
 *
 * Oynatıcı tembel yüklenir; kullanıcı hazır olmadan dokunursa istek sıraya
 * alınır ve oynatıcı kurulunca otomatik başlar. Hata durumunda tekrar dokunmak
 * oynatıcıyı sıfırdan kurmayı dener.
 */
export function AudioMessagePlayer({
  url,
  durationMs,
  isOwn,
  messageId,
  nextMessageId = null,
}: AudioMessagePlayerProps) {
  const { t } = useI18n();
  const playerRef = useRef<ExpoAudio.AudioPlayer | null>(null);
  const playRef = useRef<(resetFromStart: boolean) => boolean>(() => false);
  const nextMessageIdRef = useRef<string | null>(nextMessageId);
  const durationMsRef = useRef<number | null>(durationMs);
  const statusDurationRef = useRef<number | null>(null);
  const wantPlayRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [statusDurationMs, setStatusDurationMs] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    nextMessageIdRef.current = nextMessageId;
  }, [nextMessageId]);

  useEffect(() => {
    durationMsRef.current = durationMs;
  }, [durationMs]);

  useEffect(() => {
    let cancelled = false;
    let subscription: { remove: () => void } | null = null;
    let player: ExpoAudio.AudioPlayer | null = null;
    let handle: AudioPlaybackHandle | null = null;
    let finishHandled = false;
    const fail = () => {
      if (cancelled) return;
      wantPlayRef.current = false;
      setPlaying(false);
      setStarting(false);
      setFailed(true);
    };
    void (async () => {
      const runtime = await loadAudioRuntime();
      if (cancelled) return;
      if (!runtime) {
        fail();
        return;
      }
      try {
        await runtime
          .setAudioModeAsync({ playsInSilentMode: true })
          .catch(() => undefined);
        if (cancelled) return;
        player = runtime.createAudioPlayer(url, { updateInterval: 200 });
        playerRef.current = player;

        const safePlay = (): boolean => {
          if (cancelled || !player) return false;
          finishHandled = false;
          try {
            player.play();
            setFailed(false);
            setStarting(false);
            setPlaying(true);
            return true;
          } catch {
            fail();
            return false;
          }
        };

        const playNow = (resetFromStart: boolean): boolean => {
          if (!player || cancelled) return false;
          finishHandled = false;
          let rewind = resetFromStart;
          try {
            if (!rewind) {
              const totalSeconds =
                (statusDurationRef.current ?? durationMsRef.current ?? 0) / 1000;
              if (totalSeconds > 0 && player.currentTime >= totalSeconds - 0.08) {
                rewind = true;
              }
            }
            if (rewind && player.isLoaded && player.currentTime > 0.05) {
              setStarting(true);
              setFailed(false);
              void player
                .seekTo(0)
                .then(() => {
                  if (cancelled) return;
                  setCurrentMs(0);
                  safePlay();
                })
                .catch(() => {
                  fail();
                });
              return true;
            }
          } catch {
            // durum okunamadıysa doğrudan oynatmayı dene
          }
          if (rewind) setCurrentMs(0);
          return safePlay();
        };
        playRef.current = playNow;

        handle = {
          pause: () => {
            try {
              player?.pause();
            } catch {
              // oynatıcı zaten bırakılmış olabilir
            }
          },
          isPlaying: () => {
            try {
              return Boolean(player?.playing);
            } catch {
              return false;
            }
          },
          autoplay: () => {
            if (!player || cancelled) return false;
            return playNow(true);
          },
        };
        subscription = player.addListener(
          'playbackStatusUpdate',
          (status: ExpoAudio.AudioStatus) => {
            if (cancelled) return;
            setPlaying(Boolean(status.playing));
            setCurrentMs(Math.max(0, Math.round((status.currentTime ?? 0) * 1000)));
            if (
              typeof status.duration === 'number' &&
              Number.isFinite(status.duration) &&
              status.duration > 0
            ) {
              const nextDuration = Math.round(status.duration * 1000);
              statusDurationRef.current = nextDuration;
              setStatusDurationMs(nextDuration);
            }
            if (
              status.error ||
              status.playbackState === 'failed' ||
              status.playbackState === 'error'
            ) {
              if (status.error) {
                console.warn('[AudioMessagePlayer] playback error', url, status.error);
              }
              fail();
              return;
            }
            if (status.isLoaded || status.playing) setFailed(false);
            if (status.playing) {
              setStarting(false);
              setFailed(false);
            }
            if (status.didJustFinish && !finishHandled) {
              finishHandled = true;
              setPlaying(false);
              setStarting(false);
              setCurrentMs(0);
              notifyAudioFinished(nextMessageIdRef.current);
            }
          }
        );
        registerAudioPlayback(messageId, handle);
        if (cancelled) {
          subscription.remove();
          subscription = null;
          player.remove();
          player = null;
          return;
        }
        if (wantPlayRef.current) {
          wantPlayRef.current = false;
          playNow(false);
        }
      } catch {
        fail();
      }
    })();
    return () => {
      cancelled = true;
      if (handle) unregisterAudioPlayback(messageId, handle);
      handle = null;
      playRef.current = () => false;
      try {
        subscription?.remove();
      } catch {
        // yoksay
      }
      const current = playerRef.current ?? player;
      playerRef.current = null;
      try {
        current?.remove();
      } catch {
        // yoksay
      }
    };
  }, [messageId, url, reloadKey]);

  const toggle = useCallback(() => {
    const player = playerRef.current;
    // Önceki deneme başarısız olduysa oynatıcıyı sıfırdan kurup yeniden dene.
    if (failed) {
      beginManualAudioPlayback(messageId);
      wantPlayRef.current = true;
      setFailed(false);
      setStarting(true);
      setReloadKey((value) => value + 1);
      return;
    }
    if (!player) {
      // Oynatıcı hâlâ hazırlanıyor: dokunuşu sıraya al, hazır olunca başlat.
      beginManualAudioPlayback(messageId);
      wantPlayRef.current = true;
      setStarting(true);
      return;
    }
    try {
      if (player.playing) {
        player.pause();
        setPlaying(false);
        setStarting(false);
        return;
      }
      beginManualAudioPlayback(messageId);
      setFailed(false);
      setStarting(true);
      const started = playRef.current(false);
      if (!started) {
        setStarting(false);
        setFailed(true);
      }
    } catch {
      setStarting(false);
      setPlaying(false);
      setFailed(true);
    }
  }, [failed, messageId]);

  const totalMs = Math.max(statusDurationMs ?? 0, durationMs ?? 0);
  const progress = totalMs > 0 ? Math.min(1, currentMs / totalMs) : 0;
  const fg = isOwn ? colors.onPrimary : colors.accent;
  const soft = isOwn ? 'rgba(255,255,255,0.8)' : colors.textSecondary;
  const track = isOwn ? 'rgba(255,255,255,0.34)' : colors.borderStrong;
  const cardBg = isOwn ? 'rgba(255,255,255,0.16)' : colors.surfaceStrong;
  const buttonBg = isOwn ? colors.onPrimary : colors.accent;
  const buttonIcon = isOwn ? colors.accent : colors.onPrimary;
  const busy = starting && !playing && !failed;

  return (
    <View style={{ minWidth: 210, maxWidth: 254, gap: 6 }}>
      {/* İç kart: oynat düğmesi + dalga formu */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: 8,
          paddingVertical: 8,
          borderRadius: radius.lg,
          backgroundColor: cardBg,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            playing
              ? t('messages.pauseVoice')
              : failed
                ? t('messages.voicePlayRetry')
                : t('messages.playVoice')
          }
          onPress={toggle}
          hitSlop={6}
          style={({ pressed }) => ({
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: buttonBg,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          {busy ? (
            <ActivityIndicator size="small" color={buttonIcon} />
          ) : (
            <Ionicons
              name={playing ? 'pause' : 'play'}
              size={20}
              color={buttonIcon}
              style={playing ? undefined : { marginLeft: 2 }}
            />
          )}
        </Pressable>

        <View style={{ flex: 1, gap: 5 }}>
          <View
            pointerEvents="none"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              height: 26,
            }}
          >
            {WAVEFORM.map((height, index) => {
              const filled = (index + 0.5) / WAVEFORM.length <= progress;
              return (
                <View
                  key={index}
                  style={{
                    flex: 1,
                    height,
                    borderRadius: radius.full,
                    backgroundColor: filled ? fg : track,
                    opacity: filled ? 0.95 : 0.72,
                  }}
                />
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {playing ? (
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: fg,
                }}
              />
            ) : null}
            <AppText
              variant="small"
              color={soft}
              style={{ fontSize: 11, lineHeight: 13, fontWeight: '600' }}
            >
              {formatMediaDuration(currentMs)}
            </AppText>
          </View>
        </View>
      </View>

      {/* Kartın altında her zaman süre ya da hata/tekrar ipucu */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons
          name={failed ? 'alert-circle-outline' : 'mic-outline'}
          size={12}
          color={failed ? colors.danger : soft}
        />
        <AppText
          variant="small"
          color={failed ? colors.danger : soft}
          numberOfLines={1}
          style={{ fontSize: 11, lineHeight: 13, fontWeight: failed ? '700' : '500' }}
        >
          {failed
            ? t('messages.voicePlayFailed')
            : totalMs > 0
              ? formatMediaDuration(totalMs)
              : t('messages.previewVoice')}
        </AppText>
      </View>
    </View>
  );
}
