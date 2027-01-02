import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { colors } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n } from '@/i18n';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { roomVoiceDisplayName, type RoomVoiceParticipant } from './types';

interface RoomVoiceAvatarProps {
  participant: RoomVoiceParticipant;
  size?: number;
  /** Aktif söz sahibi / konuşuyor mu? (rozet ve halka vurgusu) */
  speaking?: boolean;
  /** Ekran odaktayken süs animasyonları çalışsın mı? (üst bileşen tek kez hesaplar) */
  motion?: boolean;
  /** Halkanın iç boşluğunu dolduran renk; arka planla aynı olmalı. */
  gapColor?: string;
  showMuteBadge?: boolean;
  showSampleBadge?: boolean;
  /** Sırada bekleyen katılımcı için kum saati rozeti. */
  showQueueBadge?: boolean;
  /** Konuşurken sağ altta mikrofon rozeti göster. */
  showSpeakingBadge?: boolean;
  /** Henüz katılmamış kullanıcının kendi avatarı için "+" rozeti. */
  showJoinBadge?: boolean;
  /** Sade görünüm: çerçeve ve süslü halka olmadan düz yuvarlak avatar. */
  plain?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

/** Pastel/modern halka paleti: lila → gökyüzü → pembe. */
const RING_COLORS = ['#C4B5FD', '#7DD3FC', '#F9A8D4'] as const;
const SPEAKING_COLORS = ['#4ADE80', '#22D3EE'] as const;

/**
 * Sesli sohbet katılımcısının modern avatarı.
 *
 * Konuşma başladığında halka yeşil-turkuaz olur ve avatar konuşma boyunca
 * yumuşakça büyüyüp küçülen bir nabız animasyonuyla canlanır; konuşma
 * bitince animasyon durur. Hareket azaltma açıkken animasyon çalışmaz.
 */
export const RoomVoiceAvatar = memo(function RoomVoiceAvatar({
  participant,
  size = 40,
  speaking = false,
  motion = true,
  gapColor = colors.surface,
  showMuteBadge = true,
  showSampleBadge = false,
  showQueueBadge = false,
  showSpeakingBadge = true,
  showJoinBadge = false,
  plain = false,
  onPress,
  accessibilityLabel,
}: RoomVoiceAvatarProps) {
  const { t } = useI18n();
  const foreground = useDecorativeMotion();
  const reduceMotion = useReduceMotion();
  const equipped = useAvatarFrame(participant.user_id);
  const hasEquippedFrame = Boolean(equipped);
  const animate = foreground && motion && !reduceMotion;
  const active = speaking || participant.on_floor;
  const [pulse] = useState(() => new Animated.Value(0));
  const [ripple] = useState(() => new Animated.Value(0));

  // Konuşma boyunca yumuşak nabız + dışa yayılan halka; konuşma bitince durur.
  useEffect(() => {
    if (!active || !animate) {
      pulse.stopAnimation();
      pulse.setValue(0);
      ripple.stopAnimation();
      ripple.setValue(0);
      return undefined;
    }
    pulse.setValue(0);
    ripple.setValue(0);
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 620,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 620,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    const rippleLoop = Animated.loop(
      Animated.timing(ripple, {
        toValue: 1,
        duration: 1_600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
    );
    pulseLoop.start();
    rippleLoop.start();
    return () => {
      pulseLoop.stop();
      rippleLoop.stop();
      pulse.stopAnimation();
      ripple.stopAnimation();
    };
  }, [active, animate, pulse, ripple]);

  const ringWidth = Math.max(2, Math.round(size * 0.07));
  const gap = Math.max(2, Math.round(size * 0.055));
  const face = Math.max(18, size - (ringWidth + gap) * 2);
  const badgeSize = Math.max(15, Math.round(size * 0.4));
  const name = roomVoiceDisplayName(participant);
  const queued = showQueueBadge && !active && participant.queued_at !== null;
  const muted = participant.muted && !active && !participant.is_sample;
  const label =
    accessibilityLabel ??
    [
      name,
      queued ? t('roomVoice.inQueue') : null,
      participant.muted ? t('roomVoice.muted') : null,
      active ? t('roomVoice.speaking') : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] });
  const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.1] });
  const rippleScale = ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.42] });
  const rippleOpacity = ripple.interpolate({
    inputRange: [0, 1],
    outputRange: [speaking ? 0.65 : 0.3, 0],
  });
  const rippleSize = size + 8;

  const badgeStyle = {
    position: 'absolute' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    width: badgeSize,
    height: badgeSize,
    borderRadius: badgeSize / 2,
    backgroundColor: colors.lobbyBackground,
    borderWidth: 1.5,
    borderColor: colors.lobbyCardBorder,
  };

  const content = (
    <View style={{ width: size + 12, height: size + 12, alignItems: 'center', justifyContent: 'center' }}>
      {active && animate ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: rippleSize,
            height: rippleSize,
            borderRadius: rippleSize / 2,
            borderWidth: 1.5,
            borderColor: speaking ? colors.lobbyLive : colors.lobbyGlowAlt,
            opacity: rippleOpacity,
            transform: [{ scale: rippleScale }],
          }}
        />
      ) : null}
      {active ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size + 10,
            height: size + 10,
            borderRadius: (size + 10) / 2,
            backgroundColor: 'rgba(74,222,128,0.22)',
            opacity: animate ? haloOpacity : 0.28,
            transform: [{ scale: animate ? haloScale : 1 }],
          }}
        />
      ) : null}
      <Animated.View style={{ transform: [{ scale: animate ? scale : 1 }] }}>
        {plain ? (
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            <Avatar
              uri={participant.avatar_url}
              name={name}
              size={size}
              userId={participant.user_id}
              storyRing={false}
            />
          </View>
        ) : hasEquippedFrame ? (
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            <Avatar
              uri={participant.avatar_url}
              name={name}
              size={size}
              userId={participant.user_id}
              storyRing={false}
            />
          </View>
        ) : (
          <LinearGradient
            colors={active ? [...SPEAKING_COLORS] : [...RING_COLORS]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: size - ringWidth * 2,
                height: size - ringWidth * 2,
                borderRadius: (size - ringWidth * 2) / 2,
                backgroundColor: gapColor,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Avatar
                uri={participant.avatar_url}
                name={name}
                size={face}
                userId={participant.user_id}
                storyRing={false}
              />
            </View>
          </LinearGradient>
        )}
      </Animated.View>

      {showJoinBadge ? (
        <View
          style={[
            badgeStyle,
            { right: 3, bottom: 3, backgroundColor: colors.lobbyGlow, borderColor: colors.lobbyGlowAlt },
          ]}
        >
          <Ionicons name="add" size={Math.round(badgeSize * 0.72)} color={colors.lobbyText} />
        </View>
      ) : showMuteBadge && muted ? (
        <View style={[badgeStyle, { right: 4, bottom: 4 }]}>
          <Ionicons name="mic-off" size={Math.round(badgeSize * 0.58)} color={colors.lobbyText} />
        </View>
      ) : active && speaking && showSpeakingBadge ? (
        <View
          style={[
            badgeStyle,
            { right: 4, bottom: 4, backgroundColor: colors.lobbyLive, borderColor: colors.lobbyLive },
          ]}
        >
          <Ionicons name="mic" size={Math.round(badgeSize * 0.56)} color={colors.lobbyBackground} />
        </View>
      ) : null}

      {queued ? (
        <View
          style={[
            badgeStyle,
            { right: 3, top: 3, backgroundColor: colors.lobbyGlowWarm, borderColor: colors.lobbyGlowWarm },
          ]}
        >
          <Ionicons
            name="hourglass-outline"
            size={Math.round(badgeSize * 0.56)}
            color={colors.lobbyText}
          />
        </View>
      ) : showSampleBadge && participant.is_sample ? (
        <View
          style={[
            badgeStyle,
            { right: 3, top: 3, backgroundColor: colors.lobbyGlow, borderColor: colors.lobbyGlow },
          ]}
        >
          <Ionicons name="sparkles" size={Math.round(badgeSize * 0.55)} color={colors.lobbyText} />
        </View>
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: pressed ? 0.82 : 1 })}
    >
      {content}
    </Pressable>
  );
});
