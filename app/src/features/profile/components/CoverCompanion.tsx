import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { CharacterStage } from '@/features/avatarBuilder/components/CharacterStage';
import { RELATION_COLOR } from '@/features/friends/relationMeta';
import type { ProfileRelation } from '@/features/friends/types';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import { useI18n, type TranslationKey } from '@/i18n';
import type { CoverPairLayout, PairHugFlip } from '../coverPair';
import { PulsingHeart } from './ProfileRelations';

interface CoverCompanionProps {
  /** Kapağa çıkan diğer kişi (sevgili, dost veya arkadaş). */
  relation: ProfileRelation;
  /** Kapağın çift yerleşimi (bkz. coverPairLayout). */
  layout: CoverPairLayout;
  /** Karakterin başı ile kartın üst kenarı arasındaki pay (coverGeometry ile aynı). */
  headRoom: number;
  /** Karakterin ayakları ile kartın alt kenarı arasındaki pay. */
  feetPad: number;
  /** Karakter animasyonu oynasın mı (kapak ekrandayken). */
  animate: boolean;
  /**
   * Sevgili kapağında hazır sarılma pozu kullanılıyorsa görselin yönü.
   * null ise iki kullanıcının kendi karakteri birbirine sokulur.
   */
  hugFlip?: PairHugFlip;
}

/**
 * Kapağın İÇİNDEKİ ikinci karakter: sevgili/dost/arkadaş olunan kişinin KENDİ
 * karakteri, sahibinin yanına sokulur. Ayak hattı ortaktır (aynı zemin), boyu
 * %94'dür; dost ve arkadaşta iki gövde hafifçe birbirine eğilir. Karşı cinsteki
 * sevgilide ise hazır sarılma pozu çizilir. Dokunmak o kişinin profiline
 * götürür; dokunuş anında profil satırı önden çekilir. Sevgilide başların
 * arasında nabız atan kalp durur.
 */
export function CoverCompanion({
  relation,
  layout,
  headRoom,
  feetPad,
  animate,
  hugFlip = null,
}: CoverCompanionProps) {
  const { t } = useI18n();
  const router = useRouter();
  // Kapağa çıkan kişinin karakteri de kendi seçimleriyle çizilir (saç, sakal,
  // yüz, ten); yalnızca hiç özelleştirilmemiş hazır kombin tek parça figürdür.
  const character = relation.avatarCharacter ?? null;
  if (!character) return null;

  const label = `${t(`relations.kind.${relation.kind}` as TranslationKey)} · @${relation.username}`;
  const openProfile = () =>
    router.push({ pathname: '/u/[username]', params: { username: relation.username, id: relation.userId } });
  const prewarm = () => prefetchPublicProfile({ id: relation.userId, username: relation.username });
  const hugging = hugFlip !== null;
  // Kalp iki başın tam ortasına ortalanır; iki figür yan yana durduğunda
  // sahibin yüzüne binmesin.
  const heartSize = Math.round(layout.accentSize * 0.62);
  const accentWidth = heartSize;

  return (
    <>
      {/* Figür, sahibininkiyle aynı tam genişlikli/alta yaslı katmanda durur.
          Sarılmada tek parça pozu ortalanır; diğer durumda kendi karakteri
          sağa ötelenip hafifçe içe eğilir (ayaklar yerinde kalır). */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: headRoom,
          bottom: feetPad,
          alignItems: 'center',
          justifyContent: 'flex-end',
          zIndex: 1,
          ...(hugging
            ? null
            : {
                transform: [{ translateX: layout.shift }, { rotate: '-4deg' }],
                transformOrigin: '50% 100%',
              }),
        }}
      >
        {hugging ? (
          <View
            style={
              hugFlip === 'flipped'
                ? { transform: [{ scaleX: -1 }] }
                : undefined
            }
          >
            <CharacterStage
              config={character}
              pose="couple"
              height={Math.round(layout.ownerHeight * 1.03)}
              interactive
              onPress={openProfile}
              onPressIn={prewarm}
              animate={animate}
              accessibilityLabel={label}
            />
          </View>
        ) : (
          <CharacterStage
            config={character}
            pose="single"
            height={layout.partnerHeight}
            interactive
            onPress={openProfile}
            onPressIn={prewarm}
            animate={animate}
            accessibilityLabel={label}
          />
        )}
      </View>

      {/* İkili ilişki vurgusu: kalp iki başın tam ortasında. Hazır sarılma
          pozunda başlar daha aşağıda olduğu için kalp yüz hizasına iner. */}
      {relation.kind === 'partner' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: Math.round(layout.accentX - accentWidth / 2),
            top: hugging
              ? layout.accentY + Math.round(layout.ownerHeight * 0.11)
              : layout.accentY,
            zIndex: 4,
            shadowColor: RELATION_COLOR[relation.kind].fg,
            shadowOpacity: 0.35,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
          }}
        >
          <PulsingHeart size={heartSize} />
        </View>
      ) : null}
    </>
  );
}
