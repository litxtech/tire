import {
  CHARACTER_LIVE_SUBJECT_HEIGHT,
  CHARACTER_LIVE_SUBJECT_TOP,
} from '@/features/avatarBuilder/catalog';
import type { CharacterGender } from '@/features/avatarBuilder/types';
import type { ProfileRelation, RelationKind } from '@/features/friends/types';

/**
 * Kapağın İÇİNDEKİ çift düzeni.
 *
 * Sevgili, dost veya arkadaş olunduğunda iki kullanıcının da KENDİ karakteri
 * profil kapağında birlikte durur (ayrı bir kartta değil). Aynı satır her iki
 * profilde de göründüğü için düzen iki tarafta da kendiliğinden kurulur:
 * profil sahibi solda, diğer kişi sağda.
 *
 * Sevgilide kapak hazır sarılma pozuyla çizilir; ama yalnızca karşı cinsteki
 * çiftte ve iki taraf da hiç özelleştirilmemiş hazır kombin giyiyorsa. Aksi
 * halde (saç/sakal/kıyafet/ten/yüz seçilmişse) hazır poz o seçimleri siler, bu
 * yüzden dost ve arkadaşta olduğu gibi iki karakter birbirine iyice sokulup
 * hafifçe içe eğilir.
 */

/** Kapağa çift olarak çıkan ilişki türleri: sevgili, dost ve arkadaş. */
export const COVER_PAIR_KINDS: readonly RelationKind[] = ['partner', 'dost', 'friend'];

/** Çift, tek karaktere yakın boyla çizilir. */
const OWNER_SCALE_PLAIN = 0.95;
/** Yanındaki kişi sahibin %94'ü boyunda durur (biraz kısa, doğal çift oranı). */
const PARTNER_SCALE = 0.94;
/**
 * İki gövdenin birbirine sokulma oranı. 0 = yan yana değer, 1 = tamamen üst
 * üste. 0.38'de eski ince çizgi film kadın figürü bile zor sığıyordu; gerçekçi
 * tek parça figürlerin kolları ve duruşu daha geniş olduğundan bu oranda biri
 * diğerinin arkasında kayboluyordu. 0.05'te gövdeler yan yana durur, omuzlar
 * temas eder; iki tarafın içe eğimi başları birbirine yaklaştırıp çift hissini
 * verir (bkz. ProfileHero ownerShiftStyle ve CoverCompanion).
 */
const PAIR_OVERLAP = 0.05;
/**
 * Yarım gövde genişliği (karakter boyuna oran). Gerçekçi tek parça
 * figürlerden ölçüldü: kadın ~0.148, erkek ~0.152 (kalça/omuz silueti).
 */
const BODY_HALF_RATIO: Record<CharacterGender, number> = { female: 0.15, male: 0.152 };

/** Sarılma pozunda görselin hangi yöne çevrileceği (null = hazır poz yok). */
export type PairHugFlip = 'default' | 'flipped' | null;

/**
 * Kapakta hazır sarılma pozu kullanılacak mı?
 *
 * Hazır çift görseli (erkek solda, kadın sağda) yalnızca karşı cinsteki
 * sevgililerde kullanılır; böylece kıyafetler sabit kalmakla birlikte poz
 * gerçek bir sarılma olur. Aynı cinsiyetteki sevgililerde ve dost/arkadaş
 * ilişkilerinde kullanıcıların kendi karakterleri yan yana sokulur.
 *
 * Bu fonksiyon yalnızca cinsiyet/kind kararını verir. Hazır poz tek parça bir
 * görsel olduğu için çağırıcı ayrıca iki karakterin de özelleştirilmemiş hazır
 * kombin olmasını şart koşar (bkz. ProfileHero'daki usesPhotoArt kontrolü).
 */
export function coverPairHug(
  kind: RelationKind,
  ownerGender: CharacterGender,
  partnerGender: CharacterGender
): PairHugFlip {
  if (kind !== 'partner' || ownerGender === partnerGender) return null;
  // Görselde erkek solda durur; profil sahibi solda olduğu için kadın sahip
  // olduğunda görsel aynalanır (kadın solda, erkek sağda).
  return ownerGender === 'female' ? 'flipped' : 'default';
}

/** Kapağa çıkacak kişiyi seçer: karakteri olan ilk (öncelikli) kayıt. */
export function pickCoverCompanion(
  items: readonly ProfileRelation[],
  excludeUserId?: string
): ProfileRelation | null {
  for (const item of items) {
    if (!COVER_PAIR_KINDS.includes(item.kind)) continue;
    if (excludeUserId && item.userId === excludeUserId) continue;
    if (!item.avatarCharacter) continue;
    return item;
  }
  return null;
}

export interface CoverPairInput {
  /** Kapak kartının ölçülmüş genişliği (dp). */
  stageWidth: number;
  /** Tam karakter boyu (dp) — coverGeometry'nin characterHeight'ı. */
  characterHeight: number;
  /** Ayak hattı (dp): kart tabanından FEET_PAD yukarıda. */
  feetLine: number;
  ownerGender: CharacterGender;
  partnerGender: CharacterGender;
}

export interface CoverPairLayout {
  /** Profil sahibinin (solda) karakter boyu, dp. */
  ownerHeight: number;
  /** Diğer kişinin (sağda) karakter boyu, dp. */
  partnerHeight: number;
  /** İki merkezin kart ortasından uzaklığı (dp): sahibi -shift, diğeri +shift. */
  shift: number;
  ownerCenterX: number;
  partnerCenterX: number;
  /** Sahibin canlı sahne kutusu (perde/bildirim hizası bu kutudan alınır). */
  ownerLiveHeight: number;
  ownerLiveTop: number;
  partnerLiveHeight: number;
  partnerLiveTop: number;
  /** Başların arasındaki vurgu (kalp) noktası ve boyu, dp. */
  accentX: number;
  accentY: number;
  accentSize: number;
}

/**
 * Çiftin kapak içindeki yerleşimi. Dönüş değerleri CharacterStage'in kendi
 * kutusuna göre verilir: her iki figür de tam genişlikte, alta yaslı bir
 * katmanda `±shift` kadar yana ötelenerek çizilir (ayak hattı bozulmaz).
 */
export function coverPairLayout({
  stageWidth,
  characterHeight,
  feetLine,
  ownerGender,
  partnerGender,
}: CoverPairInput): CoverPairLayout {
  const ownerHeight = Math.round(characterHeight * OWNER_SCALE_PLAIN);
  const partnerHeight = Math.round(ownerHeight * PARTNER_SCALE);
  const ownerHalf = BODY_HALF_RATIO[ownerGender] * ownerHeight;
  const partnerHalf = BODY_HALF_RATIO[partnerGender] * partnerHeight;
  // Gövdeler yan yana değer: omuzlar hafifçe temas eder, biri diğerinin
  // arkasında kaybolmaz. Başların yakınlığı eğimden gelir (bkz. CoverCompanion).
  const shift = Math.round(((ownerHalf + partnerHalf) * (1 - PAIR_OVERLAP)) / 2);
  const centre = stageWidth / 2;
  const live = (height: number) => {
    const liveHeight = Math.round(height / CHARACTER_LIVE_SUBJECT_HEIGHT);
    return {
      liveHeight,
      liveTop: Math.round(feetLine - height - liveHeight * CHARACTER_LIVE_SUBJECT_TOP),
    };
  };
  const owner = live(ownerHeight);
  const partner = live(partnerHeight);
  const headTop = feetLine - ownerHeight;
  return {
    ownerHeight,
    partnerHeight,
    shift,
    ownerCenterX: centre - shift,
    partnerCenterX: centre + shift,
    ownerLiveHeight: owner.liveHeight,
    ownerLiveTop: owner.liveTop,
    partnerLiveHeight: partner.liveHeight,
    partnerLiveTop: partner.liveTop,
    accentX: centre,
    accentY: Math.round(headTop + ownerHeight * 0.02),
    accentSize: Math.round(ownerHeight * 0.115),
  };
}
