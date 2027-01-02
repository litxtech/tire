/**
 * Sesli sohbet koltuğu: sandalye görseli yoktur; koltukta oturan kişinin profil
 * karakteri tam boy ve dik bir şekilde ayakta çizilir. Karakter zemine basar
 * (CharacterStage'in kendi temas gölgesi ve hafif nefes animasyonu vardır).
 * Fotoğraf avatarı olan kişilerde yuvarlak avatar zemine yakın durur; boş
 * koltukta ise sade, kesik çizgili bir "katıl" daveti gösterilir.
 *
 * Kişi konuşmaya başladığında arkasında nefes alan yeşil ışık, dışa doğru
 * yayılan iki ses halkası, karakterde hafif bir zıplama ve ayak hizasında
 * canlı ekolayzer çubukları belirir; konuşma bitince hepsi söner.
 */
import { Ionicons } from '@expo/vector-icons';
import { memo, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { colors } from '@/constants/theme';
import { CharacterStage } from '@/features/avatarBuilder/components/CharacterStage';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { SpeakingWave } from './SpeakingWave';
import { roomVoiceDisplayName, type RoomVoiceParticipant } from './types';

interface RoomVoiceSeatChairProps {
  /** Koltukta oturan kişi; boş koltukta null. */
  participant: RoomVoiceParticipant | null;
  /** Koltuğun genişliği (dp); karakter ve davet rozeti buna göre ölçeklenir. */
  width: number;
  /** Kişi o an konuşuyor mu? (arkada ışık ve ses dalgası) */
  speaking?: boolean;
  /** Süs animasyonları açık mı? (ekran odaktayken üst bileşen hesaplar) */
  motion?: boolean;
}

const RIPPLE_DURATION_MS = 1_700;

export const RoomVoiceSeatChair = memo(function RoomVoiceSeatChair({
  participant,
  width,
  speaking = false,
  motion = true,
}: RoomVoiceSeatChairProps) {
  const w = Math.max(56, Math.round(width));
  // Karakterin tam boyu için kart içindeki görsel alan; tahta sandalye
  // kaldırıldığından dikey alanın tamamı karaktere ayrılır.
  const h = Math.round(w * 1.34);
  const characterHeight = Math.round(w * 1.27);
  const reduceMotion = useReduceMotion();
  const animated = speaking && motion && !reduceMotion;
  const [pulse] = useState(() => new Animated.Value(0));
  const [rippleA] = useState(() => new Animated.Value(0));
  const [rippleB] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!animated) {
      pulse.stopAnimation();
      pulse.setValue(0);
      rippleA.stopAnimation();
      rippleA.setValue(0);
      rippleB.stopAnimation();
      rippleB.setValue(0);
      return undefined;
    }
    pulse.setValue(0);
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 560,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 560,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    // İki halka yarım tur arayla dışa doğru yayılır; kesintisiz akış hissi.
    rippleA.setValue(0);
    rippleB.setValue(0);
    const rippleLoopA = Animated.loop(
      Animated.timing(rippleA, {
        toValue: 1,
        duration: RIPPLE_DURATION_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
    );
    rippleLoopA.start();
    let rippleLoopB: ReturnType<typeof Animated.loop> | null = null;
    const timer = setTimeout(() => {
      rippleB.setValue(0);
      rippleLoopB = Animated.loop(
        Animated.timing(rippleB, {
          toValue: 1,
          duration: RIPPLE_DURATION_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        })
      );
      rippleLoopB.start();
    }, RIPPLE_DURATION_MS / 2);

    return () => {
      clearTimeout(timer);
      pulseLoop.stop();
      rippleLoopA.stop();
      rippleLoopB?.stop();
      pulse.stopAnimation();
      rippleA.stopAnimation();
      rippleB.stopAnimation();
    };
  }, [animated, pulse, rippleA, rippleB]);

  const px = (ratio: number) => Math.round(w * ratio);
  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.05] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.52] });
  const bounceScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.026] });
  const bounceY = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const rippleScale = (value: Animated.Value) =>
    value.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1.24] });
  const rippleOpacity = (value: Animated.Value) =>
    value.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] });

  const character = participant?.avatar_character ?? null;
  const name = participant ? roomVoiceDisplayName(participant) : '';

  const rippleStyle = (value: Animated.Value) => [
    styles.rippleRing,
    {
      width: px(0.86),
      height: px(1.16),
      borderRadius: px(0.43),
      borderWidth: Math.max(1.5, px(0.022)),
      borderColor: colors.lobbyLive,
      opacity: rippleOpacity(value),
      transform: [{ scale: rippleScale(value) }],
    },
  ];

  return (
    <View pointerEvents="none" style={[styles.visualArea, { width: w, height: h }]}>
      {/* Konuşma ışığı: karakterin arkasında nefes alan yumuşak yeşil hale */}
      {speaking ? (
        <Animated.View
          style={[
            styles.speakingGlow,
            {
              width: px(0.94),
              height: px(1.1),
              borderRadius: px(0.47),
              backgroundColor: colors.lobbyLive,
              opacity: animated ? glowOpacity : 0.34,
              transform: animated ? [{ scale: glowScale }] : undefined,
            },
          ]}
        />
      ) : null}

      {/* Dışa yayılan ses halkaları */}
      {animated ? (
        <>
          <Animated.View style={rippleStyle(rippleA)} />
          <Animated.View style={rippleStyle(rippleB)} />
        </>
      ) : null}

      {participant ? (
        <Animated.View
          style={[
            styles.characterWrap,
            animated
              ? { transform: [{ translateY: bounceY }, { scale: bounceScale }] }
              : null,
          ]}
        >
          {character ? (
            <CharacterStage
              config={character}
              pose="single"
              height={characterHeight}
              interactive={false}
              animate={motion}
            />
          ) : (
            <View style={styles.photoFallback}>
              <Avatar
                uri={participant.avatar_url}
                name={name}
                size={Math.max(32, px(0.68))}
                userId={participant.user_id}
                storyRing={false}
              />
              <View
                style={[
                  styles.photoShadow,
                  {
                    width: px(0.58),
                    height: Math.max(5, px(0.09)),
                    borderRadius: 999,
                    backgroundColor: colors.lobbyCardBorder,
                  },
                ]}
              />
            </View>
          )}
        </Animated.View>
      ) : (
        /* Boş koltuk: sade, kesik çizgili katılma daveti */
        <View style={styles.emptySeatWrap}>
          <View
            style={[
              styles.emptySeat,
              {
                width: px(0.72),
                height: px(0.72),
                borderRadius: px(0.36),
                backgroundColor: colors.lobbyBackgroundAlt,
                borderColor: colors.lobbyCardBorder,
              },
            ]}
          >
            <Ionicons
              name="person-add-outline"
              size={Math.max(18, px(0.26))}
              color={colors.lobbyTextSecondary}
            />
          </View>
        </View>
      )}

      {/* Ayak hizasında canlı ekolayzer: konuşma sırasında ses dalgası */}
      {speaking ? (
        <View style={styles.equalizerWrap}>
          <View style={[styles.equalizerPill, { borderColor: colors.lobbyLive }]}>
            <SpeakingWave
              motion={animated}
              height={Math.max(10, px(0.17))}
              barWidth={Math.max(2, Math.round(px(0.032)))}
              gap={Math.max(1.5, Math.round(px(0.022)))}
            />
          </View>
        </View>
      ) : null}

      {/* Sağ üst durum rozeti: konuşurken canlı ses çubukları, susmuşken mikrofon kapalı */}
      {participant && (speaking || participant.muted || participant.muted_by_admin) ? (
        <View
          style={[
            styles.statusBadge,
            {
              width: Math.max(20, px(0.28)),
              height: Math.max(20, px(0.28)),
              borderRadius: 999,
              top: px(0.02),
              right: px(0.01),
              backgroundColor: speaking ? colors.lobbyLive : colors.lobbyBackgroundAlt,
              borderColor: speaking ? colors.lobbyLive : colors.lobbyCardBorder,
            },
          ]}
        >
          {speaking ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1.5 }}>
              {[0.52, 1, 0.68].map((peak, index) => (
                <Animated.View
                  key={index}
                  style={{
                    width: 2,
                    height: Math.max(7, px(0.11)),
                    borderRadius: 2,
                    backgroundColor: colors.lobbyBackground,
                    transform: [
                      {
                        scaleY: animated
                          ? pulse.interpolate({
                              inputRange: [0, 1],
                              outputRange: [peak, index === 1 ? 1 : peak * 0.55],
                            })
                          : peak,
                      },
                    ],
                  }}
                />
              ))}
            </View>
          ) : (
            <Ionicons
              name="mic-off"
              size={Math.max(11, px(0.145))}
              color={colors.lobbyTextSecondary}
            />
          )}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  visualArea: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  speakingGlow: {
    position: 'absolute',
    bottom: 0,
  },
  rippleRing: {
    position: 'absolute',
    bottom: 0,
    backgroundColor: 'transparent',
  },
  characterWrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  photoFallback: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  photoShadow: {
    marginTop: 4,
  },
  emptySeatWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySeat: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  equalizerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  equalizerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.lobbyBackgroundAlt,
    borderWidth: 1,
    shadowColor: colors.lobbyLive,
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  statusBadge: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});
