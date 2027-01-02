import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { formatMediaDuration } from '../utils';

interface VoiceRecorderBarProps {
  mode: 'recording' | 'preview';
  /** Kayıt modunda geçen süre; önizlemede oynatma konumu. */
  durationMs: number;
  /** Önizlemedeki taslak kaydın toplam süresi. */
  totalMs?: number;
  preparing?: boolean;
  playing?: boolean;
  uploading?: boolean;
  uploadProgress?: number;
  onCancel: () => void;
  /** Kaydı durdurur ve dinlenebilir önizlemeye alır. */
  onStop: () => void;
  /** Önizlemeyi oynatır / duraklatır. */
  onTogglePlay: () => void;
  /** Taslağı gönderir. */
  onSend: () => void;
}

/** Kayıt/önizleme dalga formu için sabit yükseklik deseni. */
const RECORDING_WAVE = [
  8, 14, 20, 11, 23, 16, 9, 19, 24, 13, 8, 18, 12, 21, 10, 17, 9, 20, 14, 22, 11, 16, 10, 19,
];

/**
 * Yazma alanının yerini alan modern ses kaydı çubuğu.
 *
 * Kayıt sırasında nefes alan kırmızı nokta, belirgin saniye sayacı, canlı dalga
 * formu ve sağda "durdur ve dinle" düğmesi bulunur. Durdurulunca önizleme
 * moduna geçer: kayıt oynatılır/duraklatılır, konum ve toplam süre görünür;
 * kullanıcı isterse siler ya da gönderir.
 */
export function VoiceRecorderBar({
  mode,
  durationMs,
  totalMs = 0,
  preparing = false,
  playing = false,
  uploading = false,
  uploadProgress = 0,
  onCancel,
  onStop,
  onTogglePlay,
  onSend,
}: VoiceRecorderBarProps) {
  const { t } = useI18n();
  const [pulse] = useState(() => new Animated.Value(0));
  const isPreview = mode === 'preview';

  useEffect(() => {
    if (isPreview || preparing) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [isPreview, preparing, pulse]);

  const recordingBars = Math.min(
    RECORDING_WAVE.length,
    Math.max(1, Math.floor(durationMs / 100) % (RECORDING_WAVE.length + 4))
  );
  const previewProgress =
    totalMs > 0 ? Math.min(1, Math.max(0, durationMs / totalMs)) : 0;
  const previewBars = Math.round(previewProgress * RECORDING_WAVE.length);
  const dotOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const dotScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.12] });
  const effectiveTotal = totalMs > 0 ? totalMs : durationMs;
  const timerLabel = isPreview
    ? durationMs > 0
      ? `${formatMediaDuration(durationMs)} / ${formatMediaDuration(effectiveTotal)}`
      : formatMediaDuration(effectiveTotal)
    : formatMediaDuration(durationMs);
  const hintLabel = isPreview
    ? uploading
      ? t('messages.voiceUploading', { percent: Math.round(uploadProgress * 100) })
      : playing
        ? t('messages.voicePlayingHint')
        : t('messages.voicePreviewHint')
    : preparing
      ? t('messages.mediaPreparing')
      : t('messages.voiceRecordingHint');

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingBottom: spacing.sm,
        paddingTop: spacing.xs,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPreview ? t('messages.voiceDiscard') : t('messages.voiceCancel')}
        onPress={onCancel}
        disabled={uploading}
        hitSlop={4}
        style={({ pressed }) => ({
          width: 42,
          height: 42,
          borderRadius: 21,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          opacity: uploading ? 0.45 : pressed ? 0.75 : 1,
        })}
      >
        <Ionicons name="trash-outline" size={19} color={colors.danger} />
      </Pressable>

      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minHeight: 48,
          paddingHorizontal: 10,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
        }}
      >
        {isPreview ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t('messages.pauseVoice') : t('messages.playVoice')}
            disabled={preparing || uploading}
            onPress={onTogglePlay}
            hitSlop={6}
            style={({ pressed }) => ({
              width: 32,
              height: 32,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: uploading ? colors.surfaceStrong : colors.accent,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={colors.muted} />
            ) : (
              <Ionicons
                name={playing ? 'pause' : 'play'}
                size={16}
                color={colors.onPrimary}
                style={playing ? undefined : { marginLeft: 2 }}
              />
            )}
          </Pressable>
        ) : (
          <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: colors.danger,
                opacity: preparing ? 0.5 : dotOpacity,
                transform: [{ scale: preparing ? 1 : dotScale }],
              }}
            />
          </View>
        )}

        <View style={{ minWidth: isPreview ? 64 : 52 }}>
          <AppText
            variant="body"
            color={colors.text}
            numberOfLines={1}
            style={{ fontWeight: '700', fontSize: 14, lineHeight: 17 }}
          >
            {timerLabel}
          </AppText>
          <AppText
            variant="small"
            color={colors.muted}
            numberOfLines={1}
            style={{ fontSize: 10, lineHeight: 12 }}
          >
            {hintLabel}
          </AppText>
        </View>

        {preparing ? (
          <View style={{ flex: 1, alignItems: 'flex-end', paddingRight: 4 }}>
            <ActivityIndicator size="small" color={colors.danger} />
          </View>
        ) : (
          <View
            pointerEvents="none"
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              height: 26,
            }}
          >
            {RECORDING_WAVE.map((height, index) => {
              const active = isPreview
                ? index < previewBars
                : index < recordingBars;
              return (
                <View
                  key={index}
                  style={{
                    flex: 1,
                    height,
                    borderRadius: radius.full,
                    backgroundColor: active
                      ? isPreview
                        ? colors.accent
                        : colors.danger
                      : colors.borderStrong,
                    opacity: active ? 0.95 : 0.55,
                  }}
                />
              );
            })}
          </View>
        )}
      </View>

      {isPreview ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('messages.voiceSend')}
          disabled={uploading}
          onPress={onSend}
          hitSlop={4}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: uploading ? colors.surfaceStrong : colors.accent,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={colors.muted} />
          ) : (
            <Ionicons
              name="paper-plane"
              size={19}
              color={colors.onPrimary}
              style={{ marginLeft: -2 }}
            />
          )}
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('messages.voiceStopPreview')}
          disabled={preparing}
          onPress={onStop}
          hitSlop={4}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: preparing ? colors.surfaceStrong : colors.accent,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          {preparing ? (
            <ActivityIndicator size="small" color={colors.muted} />
          ) : (
            <Ionicons name="stop" size={18} color={colors.onPrimary} />
          )}
        </Pressable>
      )}
    </View>
  );
}
