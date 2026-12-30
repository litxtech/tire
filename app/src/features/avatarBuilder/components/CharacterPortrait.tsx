import { Animated, Easing, Image, View, type StyleProp, type ViewStyle } from 'react-native';
import { useEffect, useState } from 'react';
import { resolveConfigFace } from '../appearance';
import { characterLook, portraitPreviewStyle, resolveCharacterAsset, usesPhotoArt } from '../catalog';
import type { AvatarCharacterConfig } from '../types';
import { useReduceMotion } from '../useReduceMotion';
import { LayeredPortrait } from './LayeredCharacter';

/**
 * Karakterin daire portresi: paket içindeki şeffaf karakter görselinin baş ve
 * omuz kısmı kırpılarak yuvarlak avatarlarda gösterilir. Yükleme beklemez;
 * profil, alt sekme ve önizlemelerde aynı kırpmayı birebir çizer. Özel
 * (katmanlı) kombinlerde ve yüz/ten seçilmiş hazır kombinlerde aynı kırpma
 * katmanlardan doğrudan çizilir; ülke tiplemesi seçiliyse o ülkenin figürü
 * kullanılır.
 */
export function CharacterPortrait({
  config,
  size = 64,
  style,
  /**
   * Yavaş nefes: portre içeriği çok hafif ölçeklenip gevşer (yaklaşık 4 sn).
   * Yalnızca transform/native driver kullanılır, ek yük yok; "hareketi azalt"
   * ayarında durur. Küçük önizlemelerde varsayılan olarak kapalıdır.
   */
  breathe = false,
}: {
  config: AvatarCharacterConfig;
  size?: number;
  style?: StyleProp<ViewStyle>;
  breathe?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const alive = breathe && !reduceMotion;
  const [breath] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!alive) {
      breath.stopAnimation();
      breath.setValue(0);
      return;
    }
    const easing = Easing.inOut(Easing.quad);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 2100, easing, useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 2100, easing, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [alive, breath]);
  const photoArt = usesPhotoArt(config);
  const asset = photoArt ? resolveCharacterAsset(config) : null;
  const look = photoArt ? null : characterLook(config);
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          flex: 1,
          transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] }) }],
        }}
      >
        {asset ? (
          <Image source={asset.source} resizeMode="contain" style={portraitPreviewStyle(asset, size)} />
        ) : look ? (
          <LayeredPortrait
            gender={config.gender}
            look={look}
            skin={config.skin}
            face={resolveConfigFace(config.preset, config.face)}
            size={size}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}
