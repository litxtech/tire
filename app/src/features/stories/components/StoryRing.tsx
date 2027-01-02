import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '@/constants/theme';
import { Avatar } from '@/components/ui/Avatar';
import type { StoryMediaKind } from '../types';
import {
  STORY_RING_GLOW,
  STORY_RING_GRADIENT,
  storyRingBorder,
  storyRingGap,
  storyRingSeenBorder,
} from '../ring';

export { STORY_RING_GRADIENT };

/**
 * Şerit halkası. Okunmamış hikâyede kalın degrade çerçeve kullanılır;
 * okunmuşta avatar solmaz, çerçeve belirgin ama sade gri bir çembere döner.
 * Böylece "hikâye paylaştı" bilgisi görünür kalır ama yeni hikâye varmış gibi
 * görünmez. Son paylaşım, avatarın içinde önizleme olarak durur.
 */

/**
 * Okunmamış çerceve: aynı pembe–mor–mavi kimlik korunur, tonlar bir tık daha
 * yumuşak (pastel) seçilir ki halka keskin bir çizgi gibi değil, yumuşak bir
 * ışık halkası gibi okunsun. Dış parlama (gölge/glow) kenarı arka plandan
 * yumuşakça ayırır.
 */
const GLOW = {
  ...STORY_RING_GLOW,
  // Android'de renkli gölge elevation ile taşınır; rozetin altında ezilmesin.
  elevation: 2,
} as const;


/**
 * Sağ alta düşen artı rozeti.
 *
 * Üç kural:
 * - Rozet halkanın **kardeşi**, çocuğu değildir. Android tarafında
 *   `expo-linear-gradient` (58.0.4) degradeyi kendi yüzeyinde çizen bir yaprak
 *   View (`LinearGradientView extends View`, onDraw); rozet onun içine girince
 *   çizim sırası ve kırpma davranışı güvensizleşiyor, kart degrade/künye
 *   varyantına geçtikten (hikâye paylaşıldıktan) sonra artı "çok az görünüyordu".
 *   Dış kap sade View olduğu için rozet her varyantta aynı çizilir.
 * - Dışa taşma yok (`right/bottom: 0`). Üst kaplar Android'de varsayılan olarak
 *   kırpıcı; şeritteki her katmana `overflow: 'visible'` koymak kırılgan olurdu.
 *   Rozet halka kutusunun köşesine oturur ama merkezi dairenin içinde kaldığı
 *   için görsel olarak halkanın üstüne biner.
 * - Rozet halkanın ardından çizilir ve `zIndex` yanında `elevation` taşır.
 *   Android çizim sırasını yükseltilikle (elevation) çözer; rozet eskiden
 *   yüzün önüne geçemiyor, avatarın arkasında kalıp dairenin içinde görünüyordu.
 *
 * Dokunuş gerçek bir hedeftedir: `onPress` verilirse rozet kendi düğmesidir,
 * verilmezse süslemedir ve dokunuşu kartın kendisine bırakır.
 */
function CornerBadge({
  size,
  icon,
  background,
  onPress,
  accessibilityLabel,
}: {
  size: number;
  icon: keyof typeof Ionicons.glyphMap;
  background: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const shell = {
    position: 'absolute' as const,
    right: 0,
    bottom: 0,
    width: size,
    height: size,
    zIndex: 6,
    elevation: 6,
    borderRadius: size / 2,
    // Gölgenin şekli yuvarlak zeminden hesaplanır: saydam kabukta iOS her
    // karede pahalı gölge hesabı yapıyordu.
    backgroundColor: background,
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  };
  const face = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: background,
        borderWidth: 2,
        borderColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={size * 0.62} color={colors.onPrimary} />
    </View>
  );

  if (!onPress) {
    return (
      <View pointerEvents="none" style={shell}>
        {face}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [shell, pressed ? { opacity: 0.8 } : null]}
    >
      {face}
    </Pressable>
  );
}

/**
 * Paylaşım durumunun avatar üstündeki hâli.
 *
 * - `uploading`: yüzey yarı karartılır, ortada küçük bir gösterge döner.
 *   Sayı ayrı bir etiket olarak kartın altında durur; 66 px'lik dairenin
 *   içinde hem yüzde hem spinner okunmaz.
 * - `error`: sağ altta ünlem rozeti. Hikâye yayınlanmadı, o yüzden kartın
 *   degradesi de kabarık kalmaz; kullanıcı dokununca nedeni orada görür.
 */
export type StoryRingStatus = { kind: 'uploading'; progress: number } | { kind: 'error' };

interface StoryRingProps {
  size: number;
  /** Yeni hikâyesi olan herkesde çerceve vardır; `none` yalnızca "ekle" kartında. */
  variant: 'gradient' | 'plain' | 'none';
  avatarUri: string | null;
  username: string;
  userId?: string | null;
  /** Avatarın içine basılan son hikâye küçük resmi. */
  previewUri?: string | null;
  previewKind?: StoryMediaKind | null;
  /** Avatarın sağ altına düşen artı rozeti (kendi kartın için). */
  addBadge?: boolean;
  /** Rozete dokunuş. Verilirse rozet bağımsız düğme olur, verilmezse süstür. */
  onAddPress?: () => void;
  /** Rozet düğmesinin erişilebilirlik etiketi. */
  addLabel?: string;
  /** Devam eden ya da başarısız olan paylaşım. Rozetten önce gelir. */
  status?: StoryRingStatus | null;
}

export function StoryRing({
  size,
  variant,
  avatarUri,
  username,
  userId,
  previewUri,
  previewKind,
  addBadge = false,
  onAddPress,
  addLabel,
  status = null,
}: StoryRingProps) {
  const seen = variant === 'plain';
  // Okunmamış hikâyede kalın degrade çember; okunmuşta sade, ince gri çember.
  const border = seen ? storyRingSeenBorder(size) : storyRingBorder(size);
  const ringGap = variant === 'none' ? 0 : storyRingGap(size);
  const inner = size - border * 2 - ringGap * 2;
  const badge = Math.max(22, Math.round(size * 0.4));

  // Video işareti ile artı rozeti aynı köşeyi paylaşır; üst üste binince rozet
  // okunmaz oluyordu. Rozet alt sağ köşeyi tutuyorsa işaret üst sağa çekilir.
  const playDot =
    previewKind === 'video' ? (
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          right: 1,
          ...(addBadge ? { top: 1 } : { bottom: 1 }),
          width: badge,
          height: badge,
          borderRadius: badge / 2,
          backgroundColor: 'rgba(0,0,0,0.55)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="play" size={badge * 0.5} color="#FFFFFF" />
      </View>
    ) : null;

  const face =
    previewUri && previewUri !== avatarUri ? (
      <View style={{ width: inner, height: inner, borderRadius: radius.full }}>
        <Image
          source={{ uri: previewUri }}
          style={{ width: inner, height: inner, borderRadius: radius.full }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
        />
        {playDot}
      </View>
    ) : (
      <Avatar uri={avatarUri} name={username} size={inner} userId={userId} storyRing={false} />
    );

  const ring =
    variant === 'none' ? (
      <View
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {face}
      </View>
    ) : (
      <LinearGradient
        colors={seen ? [colors.muted, colors.muted] : [...STORY_RING_GRADIENT]}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={{
          width: size,
          height: size,
          borderRadius: radius.full,
          padding: border,
          alignItems: 'center',
          justifyContent: 'center',
          // Altındaki opak zemin gölgenin şeklini sabitler; aksi hâlde iOS
          // degrade çocuklu saydam görünümde gölgeyi verimli hesaplayamaz.
          backgroundColor: seen ? colors.muted : STORY_RING_GRADIENT[0],
          // İzlenen hikâyede avatarın kendisi solmaz; yalnızca renkli
          // parlama kalkar ve çerçeve sade gri çember olur.
          ...(seen ? null : GLOW),
        }}
      >
        {/* Halka ile avatar arasında zemin renginde ince boşluk: degrade
            kenar avatara yapışmaz, iki ucu yuvarlatılmış yumuşak bir çerçeve
            gibi durur. */}
        <View
          style={{
            width: inner + ringGap * 2,
            height: inner + ringGap * 2,
            borderRadius: radius.full,
            backgroundColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {face}
        </View>
      </LinearGradient>
    );

  // Paylaşım sürerken artı rozeti kalkar: aynı köşede iki işaret okunmaz ve
  // kullanıcı bu hâlde yeni bir hikâyeye değil devam eden işe dokunur.
  const corner =
    status?.kind === 'error' ? (
      <CornerBadge size={badge} icon="alert" background={colors.danger} />
    ) : addBadge && status?.kind !== 'uploading' ? (
      <CornerBadge
        size={badge}
        icon="add"
        background={colors.accent}
        onPress={onAddPress}
        accessibilityLabel={addLabel}
      />
    ) : null;

  return (
    <View style={{ width: size, height: size, overflow: 'visible' }}>
      {ring}
      {status?.kind === 'uploading' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: border + ringGap,
            top: border + ringGap,
            width: inner,
            height: inner,
            borderRadius: radius.full,
            backgroundColor: 'rgba(8,8,12,0.62)',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 5,
            elevation: 5,
          }}
        >
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      ) : null}
      {corner}
    </View>
  );
}
