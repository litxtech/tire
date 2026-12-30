import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  COUPLE_HUG_ASSET,
  LAYER_CANVAS,
  characterLook,
  resolveCharacterAsset,
  usesPhotoArt,
} from '../catalog';
import {
  resolveConfigFace,
  resolveSkinTone,
  type FaceExpression,
  type SkinTone,
} from '../appearance';
import { useTheme } from '@/features/theme/ThemeProvider';
import type {
  AvatarCharacterConfig,
  BendBannerAsset,
  CharacterAsset,
  CharacterGender,
  CharacterPose,
  KissPoseAsset,
  RaisedBannerAsset,
  WardrobeLook,
} from '../types';
import { useReduceMotion } from '../useReduceMotion';
import { LayeredCharacter } from './LayeredCharacter';

interface CharacterStageProps {
  /** Tam boy karakter yapılandırması; `pose="couple"` iken yok sayılır. */
  config?: AvatarCharacterConfig | null;
  pose?: CharacterPose;
  /**
   * Pankartı havaya kaldırmış hazır poz: verilirse `config`in duruşu yerine bu
   * görsel çizilir ve çubuk/kumaş hizası bozulmasın diye nefes ve ağırlık
   * kayması durur; dokunuş yalnızca hafif titreşim verir.
   */
  bannerPose?: RaisedBannerAsset | null;
  /**
   * Pankartı yere bırakma (öne eğilme) pozu: verilirse duruş yerine bu görsel
   * çizilir; kaldırılmış pozla aynı tuval ölçüsünde olduğu için aynı yükseklikle
   * çağrılır ve ayakları aynı hatta gelir. Sabit durur (bkz. `bannerPose`).
   */
  bendPose?: BendBannerAsset | null;
  /**
   * Öpücük atma pozu: verilirse `config`in duruşu ve pankart pozu yerine bu
   * görsel çizilir; kalpler ele/dudağa hizalı çıksın diye tüm döngüler durur
   * (`bannerPose` ile aynı kural: dokunuş yalnızca hafif titreşim verir).
   */
  kissPose?: KissPoseAsset | null;
  /**
   * Kahkaha tetikleyicisi: değeri her arttığında karakter kısa ve sakin bir
   * kahkaha sallantısı oynatır (iki yana hafif yatma + toparlanma). 0 hiçbir
   * şey oynatmaz. Profil ziyareti gösterisi kahkaha anında bu sayacı bir
   * artırır; böylece aynı ekran her açıldığında bir kez oynar. Yalnızca
   * transform/opacity kullanılır, ses yoktur.
   */
  laughToken?: number;
  /** Karakterin ekrandaki yüksekliği (dp). Giriş payı otomatik eklenir. */
  height: number;
  /** Karaktere dokunma hedefi (görsel tepki veya animasyon oynamaz). */
  interactive?: boolean;
  /**
   * Dokunuşun ek davranışı (ör. kapaktaki çift: profil açılır). Hareket kapalıyken
   * de çağrılır; `interactive` ile birlikte verilmelidir.
   */
  onPress?: () => void;
  /** Parmak değdiği an (hedefin verisini önceden çekmek için). */
  onPressIn?: () => void;
  /** false ise yalnızca sabit görsel çizilir (ör. küçük kart önizlemeleri). */
  animate?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

interface LayeredLook {
  gender: CharacterGender;
  look: WardrobeLook;
  skin: SkinTone;
  face: FaceExpression;
}

const LAYERED_ROOT_RATIO = 0.37;

interface BodyProps {
  asset: CharacterAsset | null;
  layered?: LayeredLook | null;
  height: number;
  pose: CharacterPose;
  /** Pankartı havaya kaldırmış poz: görsel sabit durur, yalnızca dokunuş hissi kalır. */
  posed?: boolean;
  /** Kahkaha sayacı; arttığı karede nöbet oynatılır (bkz. CharacterStageProps). */
  laughToken: number;
  interactive: boolean;
  animate: boolean;
  accessibilityLabel?: string;
  onPress?: () => void;
  onPressIn?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Şeffaf karakter görseli. Tüm hareketler yalnızca transform/opacity üzerinden
 * native driver ile çalışır; ağ isteği yapmaz, "hareketi azalt" ayarına saygı
 * duyar. Hazır, ulus ve katmanlı karakterlerin tamamı aynı sakin ritmi kullanır:
 * yavaş nefes (yaklaşık 3,6 sn) ve çok hafif ağırlık kayması. Dokunma karakterde
 * hiçbir görsel tepki veya animasyon oynatmaz (ürün kararı: "karaktere tıklayınca
 * animasyon olmasın"); yalnızca `onPress` verilmişse o çağrılır. Ezilip açılma,
 * muzip sallanma, zıplama, geriye yaslanma, kalp ve titreme gibi tepkiler
 * bilinçli olarak çizilmez. Havaya kaldırılmış pankart pozunda tüm döngüler durur:
 * çubuk, yumruklar ve kumaş aynı hizada kalsın.
 */
function CharacterBody({
  asset,
  layered,
  height,
  pose,
  posed = false,
  laughToken,
  interactive,
  animate,
  accessibilityLabel,
  onPress,
  onPressIn,
  style,
}: BodyProps) {
  const reduceMotion = useReduceMotion();
  const { mode } = useTheme();
  const motion = animate && !reduceMotion && !posed;
  const width = Math.round(height * (asset ? asset.ratio : LAYERED_ROOT_RATIO));
  /** Nefes/kahkaha yükselmesinde görselin kırpılmaması için küçük pay. */
  const footer = Math.max(2, Math.round(height * 0.03));

  // Animasyon değerleri ref değil state olarak tutulur: React Compiler kuralı
  // render sırasında ref okumayı yasaklıyor; useState ilk değeri bir kez üretir.
  const [bob] = useState(() => new Animated.Value(0));
  const [entry] = useState(() => new Animated.Value(motion ? 0 : 1));
  /**
   * Kahkaha salınımı: gövdeyi iki yana hafifçe yatıran tek değer (-1 … 1).
   * 0'dayken hiçbir etki yoktur, böylece boşta duran karakter değişmez.
   */
  const [laugh] = useState(() => new Animated.Value(0));
  /** Oynatılmış son kahkaha sayacı: aynı an, bileşen yeniden kurulsa bile, tek sefer oynar. */
  const laughedFor = useRef(0);

  useEffect(() => {
    if (!motion) {
      bob.stopAnimation();
      entry.stopAnimation();
      bob.setValue(0);
      entry.setValue(1);
      return;
    }
    const easing = Easing.inOut(Easing.quad);
    // Nefes döngüsü tüm karakter tiplerinde aynı yavaştır (yaklaşık 3,6 sn);
    // çift pozu görselde iki kişi olduğu için genlik yerine ritim aynı kalır.
    const duration = 1800;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration, easing, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration, easing, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [motion, bob, entry]);

  // Hareket kapalıyken (hareketi azalt / sabit önizleme) kahkaha değeri sıfırda kalır.
  useEffect(() => {
    if (motion) return;
    laugh.stopAnimation();
    laugh.setValue(0);
  }, [motion, laugh]);

  // Giriş: sayfa açılınca karakter yaylanmadan, sakin bir süzülmeyle yerine oturur.
  useEffect(() => {
    if (!motion) return;
    entry.setValue(0);
    Animated.spring(entry, {
      toValue: 1,
      friction: 12,
      tension: 50,
      useNativeDriver: true,
    }).start();
  }, [motion, entry]);

  // Kahkaha nöbeti: sayaç arttığında bir kez oynatılır. Sayaç değeri
  // saklandığı için aynı an, karakter görseli yeniden kurulsa (ör. gösteri
  // sırasında katman değişse) ikinci kez tekrarlanmaz. Hareket kapalıysa veya
  // sabit bir poz çiziliyorsa (pankart/öpücük) nöbet oynatılmaz; sayaç yine de
  // tüketilmiş sayılır, çünkü o karede kahkaha istenmiyordur.
  useEffect(() => {
    if (!laughToken || laughToken === laughedFor.current) return undefined;
    laughedFor.current = laughToken;
    if (!motion || posed) return undefined;
    laugh.stopAnimation();
    laugh.setValue(0);
    const waves = Animated.sequence([
      Animated.timing(laugh, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(laugh, {
        toValue: -0.75,
        duration: 180,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(laugh, {
        toValue: 0.7,
        duration: 180,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(laugh, {
        toValue: -0.45,
        duration: 170,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(laugh, {
        toValue: 0,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
    ]);
    waves.start();
    return () => waves.stop();
  }, [laughToken, motion, posed, laugh]);

  function handlePress() {
    // Dokunuş yalnızca ek davranışı (profil açma vb.) çalıştırır; karakterde
    // hiçbir animasyon, geriye yaslanma veya titreşim oynamaz.
    onPress?.();
  }

  const lift = Math.max(3, Math.round(height * 0.014));
  const bobLift =
    pose === 'couple' ? Math.round(lift * 0.6) : Math.max(2, Math.round(height * 0.007));
  const characterTransform = [
    { translateY: Animated.multiply(bob, -bobLift) },
    { scale: entry.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
  ];
  const entryTransform = [
    { translateY: entry.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
  ];
  // Yumuşak ağırlık kayması: gövde nefesle birlikte çok hafifçe bir yana süzülür.
  const swayX = Math.max(1, Math.round(height * 0.004));
  const swayTransform = [
    {
      translateX: bob.interpolate({
        inputRange: [0, 1],
        outputRange: [-swayX, swayX],
      }),
    },
    {
      rotate: bob.interpolate({
        inputRange: [0, 1],
        outputRange: ['-0.45deg', '0.45deg'],
      }),
    },
    { scale: bob.interpolate({ inputRange: [0, 1], outputRange: [1, 1.006] }) },
  ];
  // Kahkaha salınımı: gövde iki yana hafifçe yatar ve toparlanır. `laugh`
  // 0'dayken tüm bileşenler etkisizdir, yani boşta duran karakter eskisi gibi çizilir.
  const laughLean = Math.max(2, Math.round(height * 0.01));
  const laughTransform = [
    {
      rotate: laugh.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: ['-2.2deg', '0deg', '2.2deg'],
      }),
    },
    {
      translateY: laugh.interpolate({
        inputRange: [-1, -0.5, 0, 0.5, 1],
        outputRange: [-laughLean, 0, -Math.round(laughLean * 0.4), 0, -laughLean],
      }),
    },
  ];
  // Temas gölgesi: ayakların altında yumuşak elips; nefes alırken daralıp
  // soluklaşır, karakter zemine "oturmuş" görünür.
  const shadowOpacity = Animated.multiply(
    entry,
    bob.interpolate({ inputRange: [0, 1], outputRange: [0.72, 0.52] })
  );
  const shadowScaleX = bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] });
  const shadowScaleY = bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });
  const shadowColor = mode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(88,28,66,0.2)';
  // Katmanlı özel karakter: kanvas (3:4), karakterin boyu `height` olacak
  // şekilde ölçeklenir ve konteynerin üstüne hizalanır; kök genişliği aynı
  // kaldığı için mevcut yerleşimler (kartlar, sahne, ilişkiler) değişmez.
  const canvasHeight = layered ? height / LAYER_CANVAS.subjectHeight : 0;
  const canvasWidth = canvasHeight * (LAYER_CANVAS.w / LAYER_CANVAS.h);
  const layeredVisual = layered ? (
    <LayeredCharacter
      gender={layered.gender}
      look={layered.look}
      skin={layered.skin}
      face={layered.face}
      width={canvasWidth}
      height={canvasHeight}
      left={(width - canvasWidth) / 2}
      top={-LAYER_CANVAS.subjectTop * canvasHeight}
    />
  ) : null;

  const visual = (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'flex-end' }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: Math.max(0, Math.round(height * 0.004)),
          width: Math.round(
            width * (pose === 'couple' ? 0.84 : posed ? 0.46 : layered ? 0.58 : 0.66)
          ),
          height: Math.max(5, Math.round(height * 0.032)),
          borderRadius: 999,
          backgroundColor: shadowColor,
          opacity: shadowOpacity,
          transform: [{ scaleX: shadowScaleX }, { scaleY: shadowScaleY }],
        }}
      />
      <Animated.View style={{ width, height, transform: entryTransform, opacity: entry }}>
        <Animated.View style={{ flex: 1, transform: characterTransform }}>
          <Animated.View style={{ flex: 1, transform: swayTransform }}>
            <Animated.View style={{ flex: 1, transform: laughTransform }}>
              {asset ? (
                <Image
                  source={asset.source}
                  resizeMode="contain"
                  accessible={!interactive && Boolean(accessibilityLabel)}
                  accessibilityLabel={!interactive ? accessibilityLabel : undefined}
                  style={{ width, height }}
                />
              ) : (
                layeredVisual
              )}
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );

  let content: ReactNode = visual;
  if (interactive) {
    content = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={handlePress}
        onPressIn={onPressIn}
      >
        {visual}
      </Pressable>
    );
  }

  return (
    <View
      pointerEvents={interactive ? 'box-none' : 'none'}
      style={[
        {
          width,
          height: height + footer,
          alignItems: 'center',
          justifyContent: 'flex-end',
        },
        style,
      ]}
    >
      {content}
    </View>
  );
}

export function CharacterStage(props: CharacterStageProps) {
  const {
    config,
    pose = 'single',
    height,
    interactive = false,
    animate = true,
    bannerPose = null,
    bendPose = null,
    kissPose = null,
    laughToken = 0,
    ...rest
  } = props;
  // Özel pozu olan karakterde (öpücük / pankartı kaldırma / pankartı yere bırakma)
  // tek parça poz görseli çizilir; sıra: öpücük > kaldırılmış > eğilmiş. Hepsi
  // tek karakterlidir.
  const kiss = pose === 'single' ? kissPose : null;
  const raised = pose === 'single' && !kiss ? bannerPose : null;
  const bent = pose === 'single' && !kiss && !raised ? bendPose : null;
  const asset = useMemo(
    () =>
      kiss ??
      raised ??
      bent ??
      (pose === 'couple' ? COUPLE_HUG_ASSET : resolveCharacterAsset(config)),
    [config, pose, kiss, raised, bent]
  );
  const layered = useMemo<LayeredLook | null>(() => {
    if (pose === 'couple' || raised || kiss || bent || !config) return null;
    // Özel kombinler ve yüz/ten seçilmiş hazır kombinler katmanlı çizilir.
    if (usesPhotoArt(config)) return null;
    return {
      gender: config.gender,
      look: characterLook(config),
      skin: resolveSkinTone(config.skin),
      face: resolveConfigFace(config.preset, config.face),
    };
  }, [config, pose, raised, kiss, bent]);
  if (!asset && !layered) return null;
  return (
    <CharacterBody
      asset={asset}
      layered={layered}
      height={height}
      pose={pose}
      posed={Boolean(raised || kiss || bent)}
      laughToken={laughToken}
      interactive={interactive}
      animate={animate}
      accessibilityLabel={rest.accessibilityLabel}
      onPress={rest.onPress}
      onPressIn={rest.onPressIn}
      style={rest.style}
    />
  );
}