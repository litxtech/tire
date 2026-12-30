import type { ImageSourcePropType } from 'react-native';
import type { TranslationKey } from '@/i18n';
import type {
  AvatarCharacterConfig,
  BendBannerAsset,
  CharacterAsset,
  CharacterClip,
  CharacterGender,
  CharacterNation,
  CharacterOutfit,
  CharacterPose,
  CharacterPreset,
  GenderOption,
  KissPoseAsset,
  NationOption,
  OutfitOption,
  RaisedBannerAsset,
  WardrobeLook,
  WardrobeSlot,
} from './types';
import {
  WARDROBE,
  type WardrobeItem,
} from './wardrobe.generated';
import {
  findRemoteWardrobeItem,
  isRemoteWardrobePending,
  looksLikeRemoteWardrobeId,
  publishedRemoteWardrobeEntries,
  type WardrobeCatalogSnapshot,
} from './remoteWardrobe';
import { isFaceExpression, resolveSkinTone } from './appearance';
import { extraWardrobeItems, findExtraWardrobeItem } from './wardrobeExtras';

export type { WardrobeItem } from './wardrobe.generated';
export { LAYER_BASE, LAYER_CANVAS, LAYER_PORTRAIT, WARDROBE } from './wardrobe.generated';

/**
 * Profilde gösterilen şeffaf karakter kataloğu. Görseller uygulama paketiyle
 * gelir (ağ isteği yoktur); yeni kıyafet eklemek için yalnızca buraya bir
 * satır ve assets/characters altına bir PNG eklenir.
 */
const CHARACTER_ASSETS: Record<`${CharacterGender}-${CharacterOutfit}`, CharacterAsset> = {
  'female-casual': {
    source: require('../../../assets/characters/female-casual.png'),
    ratio: 323 / 900,
    portraitFocusX: 0.421,
  },
  'female-hoodie': {
    source: require('../../../assets/characters/female-hoodie.png'),
    ratio: 330 / 900,
    portraitFocusX: 0.446,
  },
  'female-jacket': {
    source: require('../../../assets/characters/female-jacket.png'),
    ratio: 339 / 900,
    portraitFocusX: 0.438,
  },
  'male-casual': {
    source: require('../../../assets/characters/male-casual.png'),
    ratio: 327 / 900,
    portraitFocusX: 0.459,
  },
  'male-hoodie': {
    source: require('../../../assets/characters/male-hoodie.png'),
    ratio: 334 / 900,
    portraitFocusX: 0.478,
  },
  'male-jacket': {
    source: require('../../../assets/characters/male-jacket.png'),
    ratio: 335 / 900,
    portraitFocusX: 0.469,
  },
};

/**
 * Ülke tiplemesi figürleri: her ülke × cinsiyet için tek parça gerçekçi şeffaf
 * figür (900 px, `assets/characters/nations/`). Yüz, saç, ten ve kıyafet
 * görselin kendisinde birlikte gelir. Bu figürlerin özel poz görselleri ve
 * canlı klipleri yoktur; profil mevcut zarif yedeklere düşer (pankart perdesi,
 * duruş pozu, nefes animasyonu).
 */
type NationFigureKey = `${CharacterNation}-${CharacterGender}`;

const NATION_FIGURES: Partial<Record<NationFigureKey, CharacterAsset>> = {
  'tr-female': {
    source: require('../../../assets/characters/nations/tr-female.png'),
    ratio: 0.3567,
    portraitFocusX: 0.472,
  },
  'tr-male': {
    source: require('../../../assets/characters/nations/tr-male.png'),
    ratio: 0.3789,
    portraitFocusX: 0.461,
  },
  'cn-female': {
    source: require('../../../assets/characters/nations/cn-female.png'),
    ratio: 0.31,
    portraitFocusX: 0.471,
  },
  'cn-male': {
    source: require('../../../assets/characters/nations/cn-male.png'),
    ratio: 0.3433,
    portraitFocusX: 0.488,
  },
  'jp-female': {
    source: require('../../../assets/characters/nations/jp-female.png'),
    ratio: 0.3278,
    portraitFocusX: 0.504,
  },
  'jp-male': {
    source: require('../../../assets/characters/nations/jp-male.png'),
    ratio: 0.3678,
    portraitFocusX: 0.479,
  },
  'in-female': {
    source: require('../../../assets/characters/nations/in-female.png'),
    ratio: 0.3567,
    portraitFocusX: 0.46,
  },
  'in-male': {
    source: require('../../../assets/characters/nations/in-male.png'),
    ratio: 0.3611,
    portraitFocusX: 0.476,
  },
  'ru-female': {
    source: require('../../../assets/characters/nations/ru-female.png'),
    ratio: 0.3589,
    portraitFocusX: 0.454,
  },
  'ru-male': {
    source: require('../../../assets/characters/nations/ru-male.png'),
    ratio: 0.37,
    portraitFocusX: 0.501,
  },
  'ng-female': {
    source: require('../../../assets/characters/nations/ng-female.png'),
    ratio: 0.3456,
    portraitFocusX: 0.427,
  },
  'ng-male': {
    source: require('../../../assets/characters/nations/ng-male.png'),
    ratio: 0.3789,
    portraitFocusX: 0.425,
  },
  've-female': {
    source: require('../../../assets/characters/nations/ve-female.png'),
    ratio: 0.37,
    portraitFocusX: 0.423,
  },
  've-male': {
    source: require('../../../assets/characters/nations/ve-male.png'),
    ratio: 0.3589,
    portraitFocusX: 0.501,
  },
  'co-female': {
    source: require('../../../assets/characters/nations/co-female.png'),
    ratio: 0.34,
    portraitFocusX: 0.443,
  },
  'co-male': {
    source: require('../../../assets/characters/nations/co-male.png'),
    ratio: 0.3478,
    portraitFocusX: 0.476,
  },
};

/** Ülke tiplemesi figürü (bilinmeyen anahtar için null). */
export function nationAsset(
  gender: CharacterGender,
  nation: CharacterNation
): CharacterAsset | null {
  return NATION_FIGURES[`${nation}-${gender}`] ?? null;
}

/** Sevgili (sarılma) pozu: iki kişinin iç içe geçtiği tek parça şeffaf görsel. */
export const COUPLE_HUG_ASSET: CharacterAsset = {
  source: require('../../../assets/characters/couple-hug.png'),
  ratio: 472 / 960,
};

/**
 * Paket içi daire portre görselleri. Arka planda (ekran yakalama olmadan)
 * otomatik karakter oluşturulurken `avatar_url` alanına yüklenmek üzere
 * hazır kırpılmış 256×256 şeffaf PNG'lerdir. Hazır kombinlerin portresi
 * tam boy görselleriyle birebir aynı kırpmadır; `base` yeni hesabın
 * atlet/şort mankeninin baş bölgesidir.
 */
export type CharacterPortraitKey = `${CharacterGender}-${CharacterOutfit | 'base'}`;

const CHARACTER_PORTRAITS: Record<CharacterPortraitKey, ImageSourcePropType> = {
  'female-base': require('../../../assets/characters/portraits/female-base.png'),
  'female-casual': require('../../../assets/characters/portraits/female-casual.png'),
  'female-hoodie': require('../../../assets/characters/portraits/female-hoodie.png'),
  'female-jacket': require('../../../assets/characters/portraits/female-jacket.png'),
  'male-base': require('../../../assets/characters/portraits/male-base.png'),
  'male-casual': require('../../../assets/characters/portraits/male-casual.png'),
  'male-hoodie': require('../../../assets/characters/portraits/male-hoodie.png'),
  'male-jacket': require('../../../assets/characters/portraits/male-jacket.png'),
};

/** Ülke tiplemesi figürlerinin paket içi daire portreleri (256×256). */
const NATION_PORTRAITS: Partial<Record<NationFigureKey, ImageSourcePropType>> = {
  'tr-female': require('../../../assets/characters/portraits/nations/tr-female.png'),
  'tr-male': require('../../../assets/characters/portraits/nations/tr-male.png'),
  'cn-female': require('../../../assets/characters/portraits/nations/cn-female.png'),
  'cn-male': require('../../../assets/characters/portraits/nations/cn-male.png'),
  'jp-female': require('../../../assets/characters/portraits/nations/jp-female.png'),
  'jp-male': require('../../../assets/characters/portraits/nations/jp-male.png'),
  'in-female': require('../../../assets/characters/portraits/nations/in-female.png'),
  'in-male': require('../../../assets/characters/portraits/nations/in-male.png'),
  'ru-female': require('../../../assets/characters/portraits/nations/ru-female.png'),
  'ru-male': require('../../../assets/characters/portraits/nations/ru-male.png'),
  'ng-female': require('../../../assets/characters/portraits/nations/ng-female.png'),
  'ng-male': require('../../../assets/characters/portraits/nations/ng-male.png'),
  've-female': require('../../../assets/characters/portraits/nations/ve-female.png'),
  've-male': require('../../../assets/characters/portraits/nations/ve-male.png'),
  'co-female': require('../../../assets/characters/portraits/nations/co-female.png'),
  'co-male': require('../../../assets/characters/portraits/nations/co-male.png'),
};

/**
 * Hazır kombin, ülke tiplemesi veya temel (soğuk) görünüm için paket içi
 * portre kaynağı. Ülke tiplemesi seçiliyse o ülkenin kendi portresi kullanılır.
 */
export function bundledCharacterPortrait(
  gender: CharacterGender,
  preset: CharacterPreset | 'base',
  nation?: CharacterNation | null
): ImageSourcePropType | null {
  if (isCharacterNation(nation)) {
    return NATION_PORTRAITS[`${nation}-${gender}`] ?? null;
  }
  const key: CharacterPortraitKey = `${gender}-${preset === 'custom' ? 'base' : preset}`;
  return CHARACTER_PORTRAITS[key] ?? null;
}

/**
 * Özel kombinlerde görünen üst/alt katman var mı? Yeni hesabın temel
 * görünümünde (atlet ve şort) hiçbir dış giysi katmanı yoktur.
 */
export function isColdLook(gender: CharacterGender, look: WardrobeLook): boolean {
  const top = resolveWardrobeItem(gender, 'top', look.top);
  const bottom = resolveWardrobeItem(gender, 'bottom', look.bottom);
  const hasTop = Boolean(top?.layer);
  const hasBottom = Boolean(bottom?.layer);
  return !hasTop && !hasBottom;
}

/** Karakter üşüyor/soğuk mu (temel atlet-şort görünümünde mi)? */
export function isColdCharacter(config: AvatarCharacterConfig | null | undefined): boolean {
  if (!config || config.preset !== 'custom') return false;
  return isColdLook(config.gender, normalizeLook(config.gender, config));
}

/** Yeni hesabın başlangıç görünümü: atlet ve şort, hiçbir kıyafet katmanı yok. */
export function newAccountCharacter(gender: CharacterGender): AvatarCharacterConfig {
  return {
    v: 2,
    gender,
    preset: 'custom',
    outfit: 'casual',
    ...emptyWardrobeLook(),
  };
}

/**
 * Profildeki cinsiyet/çekim alanından karakter mankeni cinsiyetini seçer.
 * Doğrulanmış kimlik cinsiyeti varsa önce o kullanılır.
 */
export function characterGenderFor(
  gender?: string | null,
  identityGender?: string | null
): CharacterGender {
  const raw = (identityGender ?? gender ?? '').trim().toLowerCase();
  if (raw === 'male' || raw === 'man' || raw === 'gay' || raw === 'trans_man') return 'male';
  return 'female';
}

/** FNV-1a: kullanıcı kimliğinden kararlı, dengeli bir sayı üretir. */
function stableHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mevcut hesap için otomatik hazır kombin: cinsiyetine uygun, kullanıcıya
 * göre kararlı biçimde günlük/kapüşonlu/ceket kombinlerinden biri seçilir.
 */
export function autoDressedCharacter(
  gender: CharacterGender,
  seed: string
): AvatarCharacterConfig {
  const outfits: readonly CharacterOutfit[] = ['casual', 'hoodie', 'jacket'];
  const index = stableHash(`${seed}:${gender}`) % outfits.length;
  return presetCharacter(gender, outfits[index] ?? 'casual');
}

/** Daire avatar olarak uygulamanın ürettiği portre anahtarını tanır. */
export function isCharacterPortraitKey(key: string | null | undefined): boolean {
  return Boolean(key && /character-portrait\.[a-z0-9]+$/i.test(key));
}

/**
 * Canlı karakter klipleri (önceden üretilmiş kısa, sessiz döngüler).
 *
 * Video şeffaf olamadığı için karakter klipte pastel bir zemin üzerinde durur.
 * Zeminin dikey gradyanı `CHARACTER_LIVE_BACKDROP` ile aynıdır; sahne kartı bu
 * gradyanı kullandığında klip zemini kartın geri kalanıyla dikişsiz bütünleşir.
 * Klipler yüksek çözünürlüklü değildir (cihaz ısınmasın diye küçük ve hafif);
 * yalnızca açık/pembe temada, ekran odaktayken oynatılır.
 */
export const CHARACTER_LIVE_BACKDROP = ['#FCE8F1', '#F7EEFF'] as const;
export const CHARACTER_LIVE_RATIO = 9 / 16;
/**
 * Klip karesinde karakterin üst boşluğu ve boyu (kare yüksekliğine göre).
 * Şeffaf PNG yedeği, video ile aynı yere ve boyuta otursun diye kullanılır.
 */
export const CHARACTER_LIVE_SUBJECT_TOP = 0.073;
export const CHARACTER_LIVE_SUBJECT_HEIGHT = 0.867;

const CHARACTER_LIVE_CLIPS: Partial<
  Record<`${CharacterGender}-${CharacterOutfit}`, CharacterClip>
> = {
  'male-casual': {
    source: require('../../../assets/characters/live/male-casual.mp4'),
    ratio: CHARACTER_LIVE_RATIO,
  },
  'male-hoodie': {
    source: require('../../../assets/characters/live/male-hoodie.mp4'),
    ratio: CHARACTER_LIVE_RATIO,
  },
  'male-jacket': {
    source: require('../../../assets/characters/live/male-jacket.mp4'),
    ratio: CHARACTER_LIVE_RATIO,
  },
  // Erkek hazır kombinleri için canlı klip vardır; kadın hazır kombinleri
  // gerçekçi figürle şeffaf PNG sahnesinde (nefes/salınım animasyonuyla) çizilir,
  // özel kombinler ve çift pozu da PNG sahnesine düşer.
};

/** Yapılandırmaya karşılık gelen canlı klip; çift pozu, özel kombin veya kayıtsız kombin null. */
export function resolveCharacterClip(
  config: AvatarCharacterConfig | null | undefined,
  pose: 'single' | 'couple' = 'single'
): CharacterClip | null {
  if (!config || pose !== 'single') return null;
  // Ülke tiplemesi figürlerinin canlı klibi yoktur; şeffaf PNG sahnesinde
  // nefes/salınım animasyonuyla çizilirler.
  if (usesNationFigure(config)) return null;
  // Yüz/ten değiştirilmiş hazır kombinler katmanlı çizilir; klipteki tek parça
  // görsel seçilen yüz ve teni göstermeyeceği için klip oynatılmaz.
  if (!usesPhotoArt(config)) return null;
  return CHARACTER_LIVE_CLIPS[`${config.gender}-${config.preset}`] ?? null;
}

export const GENDERS: GenderOption[] = [
  { id: 'female', labelKey: 'character.gender.female', icon: 'female' },
  { id: 'male', labelKey: 'character.gender.male', icon: 'male' },
];

/** Ülke tiplemeleri (profil karakteri ülke tipleri); sırası seçim ızgarasıdır. */
export const NATIONS: NationOption[] = [
  { id: 'tr', labelKey: 'character.nation.tr' },
  { id: 'cn', labelKey: 'character.nation.cn' },
  { id: 'jp', labelKey: 'character.nation.jp' },
  { id: 'in', labelKey: 'character.nation.in' },
  { id: 'ru', labelKey: 'character.nation.ru' },
  { id: 'ng', labelKey: 'character.nation.ng' },
  { id: 've', labelKey: 'character.nation.ve' },
  { id: 'co', labelKey: 'character.nation.co' },
];
const NATION_IDS = new Set<string>(NATIONS.map((nation) => nation.id));

export function isCharacterNation(value: unknown): value is CharacterNation {
  return typeof value === 'string' && NATION_IDS.has(value);
}

export const OUTFITS: OutfitOption[] = [
  { id: 'casual', labelKey: 'character.outfit.casual', descriptionKey: 'character.outfit.casualDesc' },
  { id: 'hoodie', labelKey: 'character.outfit.hoodie', descriptionKey: 'character.outfit.hoodieDesc' },
  { id: 'jacket', labelKey: 'character.outfit.jacket', descriptionKey: 'character.outfit.jacketDesc' },
];

const OUTFIT_IDS = new Set<string>(OUTFITS.map((outfit) => outfit.id));

export function isCharacterGender(value: unknown): value is CharacterGender {
  return value === 'female' || value === 'male';
}

export function isCharacterOutfit(value: unknown): value is CharacterOutfit {
  return typeof value === 'string' && OUTFIT_IDS.has(value);
}

/** Gardırop bölüm sırası (çizim sırası ayrıdır: bkz. LAYER_ORDER). */
export const WARDROBE_SLOTS: readonly WardrobeSlot[] = [
  'top',
  'bottom',
  'shoes',
  'slippers',
  'hair',
  'beard',
];

/** Cinsiyete göre gösterilen bölümler (sakal yalnızca erkekte). */
export const WARDROBE_TABS: Record<CharacterGender, WardrobeSlot[]> = {
  female: ['top', 'bottom', 'shoes', 'slippers', 'hair'],
  male: ['top', 'bottom', 'shoes', 'slippers', 'hair', 'beard'],
};

export const SLOT_LABEL_KEYS: Record<WardrobeSlot, TranslationKey> = {
  top: 'character.category.top',
  bottom: 'character.category.bottom',
  shoes: 'character.category.shoes',
  slippers: 'character.category.slippers',
  hair: 'character.category.hair',
  beard: 'character.category.beard',
};

export function emptyWardrobeLook(): WardrobeLook {
  return { top: null, bottom: null, shoes: null, slippers: null, hair: null, beard: null };
}

const emptyLook = emptyWardrobeLook;

function findItem(
  gender: CharacterGender,
  slot: WardrobeSlot,
  id: string | null | undefined,
  catalog?: WardrobeCatalogSnapshot
) {
  if (!id) return null;
  return (
    WARDROBE[gender][slot].find((item) => item.id === id) ??
    findExtraWardrobeItem(gender, slot, id) ??
    findRemoteWardrobeItem(gender, slot, id, catalog) ??
    null
  );
}

/**
 * Kimliği o cinsiyet/bölüm için geçerliyse döndürür, değilse null.
 * Paket içi parçaların yanı sıra yönetici onaylı uzaktan parçalar da çözülür.
 */
export function resolveWardrobeItem(
  gender: CharacterGender,
  slot: WardrobeSlot,
  id: string | null | undefined,
  catalog?: WardrobeCatalogSnapshot
): WardrobeItem | null {
  return findItem(gender, slot, id, catalog);
}

/**
 * Kataloğa yeni eklenen parçalar üretilen listede `since` (ISO tarih) taşır.
 * Karakter ekranı bu parçaları NEW_ITEM_DAYS gün boyunca "Yeni" etiketiyle
 * gösterir; süre dolunca etiket kendiliğinden kaybolur, parça kalır.
 */
export const NEW_ITEM_DAYS = 21;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isNewWardrobeItem(item: Pick<WardrobeItem, 'since'>, now: number = Date.now()): boolean {
  if (!item.since) return false;
  const since = Date.parse(item.since);
  if (Number.isNaN(since)) return false;
  return now >= since && now - since < NEW_ITEM_DAYS * DAY_MS;
}

/** Bir kategoride hâlâ "Yeni" etiketi taşıyan parça sayısı (sekme noktası). */
export function newWardrobeCount(
  gender: CharacterGender,
  slot: WardrobeSlot,
  now: number = Date.now()
): number {
  const bundled =
    WARDROBE[gender][slot].filter((item) => isNewWardrobeItem(item, now)).length +
    extraWardrobeItems(gender, slot).filter((item) => isNewWardrobeItem(item, now)).length;
  // Yönetici onayıyla yeni yayınlanan uzaktan parçalar da aynı süreyle "Yeni" sayılır.
  const remote = publishedRemoteWardrobeEntries(gender, slot).filter((entry) =>
    isNewWardrobeItem(entry, now)
  ).length;
  return bundled + remote;
}

/** O cinsiyetin tüm kategorilerindeki güncel "Yeni" parça sayısı. */
export function newWardrobeTotal(gender: CharacterGender, now: number = Date.now()): number {
  return WARDROBE_SLOTS.reduce((sum, slot) => sum + newWardrobeCount(gender, slot, now), 0);
}

/** Hazır kombinlerin katmanlı karşılıkları: özel moda geçerken başlangıç görünümü. */
export const PRESET_LOOKS: Record<CharacterGender, Record<CharacterOutfit, WardrobeLook>> = {
  female: {
    casual: {
      top: 'f-top-crop-white',
      bottom: 'f-bottom-jeans-wide-lightgrey',
      shoes: 'f-shoes-sneakers-white',
      slippers: null,
      hair: 'f-hair-long-straight-brown',
      beard: null,
    },
    hoodie: {
      top: 'f-top-hoodie-cream',
      bottom: 'f-bottom-leggings-black',
      shoes: 'f-shoes-sneakers-white',
      slippers: null,
      hair: 'f-hair-long-straight-brown',
      beard: null,
    },
    jacket: {
      top: 'f-top-jacket-beige',
      bottom: 'f-bottom-jeans-blue',
      shoes: 'f-shoes-sneakers-white',
      slippers: null,
      hair: 'f-hair-long-straight-brown',
      beard: null,
    },
  },
  male: {
    casual: {
      top: 'm-top-striped-navy',
      bottom: 'm-bottom-jeans-darkgrey',
      shoes: 'm-shoes-sneakers-white',
      slippers: null,
      hair: 'm-hair-quiff-brown',
      beard: 'm-beard-short-brown',
    },
    hoodie: {
      top: 'm-top-hoodie-charcoal',
      bottom: 'm-bottom-cargo-black',
      shoes: 'm-shoes-sneakers-white',
      slippers: null,
      hair: 'm-hair-quiff-brown',
      beard: 'm-beard-short-brown',
    },
    jacket: {
      top: 'm-top-bomber-olive',
      bottom: 'm-bottom-jeans-darkblue',
      shoes: 'm-shoes-sneakers-white',
      slippers: null,
      hair: 'm-hair-quiff-brown',
      beard: 'm-beard-short-brown',
    },
  },
};

/**
 * Seçilen parçaları o cinsiyete göre geçerli hâle getirir: bilinmeyen
 * kimlikler atılır, sakal yalnızca erkekte kalır, ayakkabı ile terlik aynı
 * anda giyilemez (biri seçiliyse diğeri boşaltılır) ve üst üste giyilen
 * katmanların sırası sabittir.
 */
export function normalizeLook(gender: CharacterGender, look: Partial<WardrobeLook> | null | undefined): WardrobeLook {
  const next = emptyLook();
  if (!look) return next;
  for (const slot of WARDROBE_SLOTS) {
    const id = look[slot];
    const found = findItem(gender, slot, id);
    if (found) {
      next[slot] = found.id;
    } else if (id && isRemoteWardrobePending() && looksLikeRemoteWardrobeId(gender, slot, id)) {
      // Katalog bu oturumda henüz alınamadı: kayıtlı uzaktan parça korunur.
      next[slot] = id;
    } else {
      next[slot] = null;
    }
  }
  if (gender === 'female') next.beard = null;
  if (next.shoes && next.slippers) {
    // ikisi birden kayıtlıysa ayakkabı önceliklidir
    next.slippers = null;
  }
  return next;
}

/** Kayıttaki karakterin geçerli katmanlı görünümü (hazır kombinde de dolu döner). */
export function characterLook(config: AvatarCharacterConfig): WardrobeLook {
  if (config.preset !== 'custom') {
    return { ...PRESET_LOOKS[config.gender][config.preset] };
  }
  // Özel modda hiç parça seçilmemişse boş görünüm korunur: bu, yeni hesabın
  // atlet/şort temel mankenidir ("Beni giydir"). Hazır kombine geri düşülmez.
  return normalizeLook(config.gender, config);
}

/** Sunucudan gelen jsonb değerini güvenli biçimde yapılandırmaya çevirir. */
export function parseAvatarCharacter(value: unknown): AvatarCharacterConfig | null {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (!isCharacterGender(record.gender)) return null;
  const gender = record.gender;
  const flags = {
    ...(record.keepPhoto === true ? { keepPhoto: true as const } : {}),
    ...(record.characterPortrait === true ? { characterPortrait: true as const } : {}),
  };
  const skin = resolveSkinTone(record.skin);
  // Yüz kayıtlı değilse kombin türüne göre çözülür (özel: sevimli, hazır: özgün).
  const faceField = isFaceExpression(record.face) ? { face: record.face } : {};

  // v1 kayıtları: yalnızca hazır kombin vardı → aynı görünümle v2'ye taşınır.
  if (record.v === 1) {
    if (!isCharacterOutfit(record.outfit)) return null;
    return {
      v: 2,
      gender,
      preset: record.outfit,
      outfit: record.outfit,
      ...PRESET_LOOKS[gender][record.outfit],
      skin,
      ...faceField,
      ...flags,
    };
  }
  if (record.v !== 2) return null;
  const outfit = isCharacterOutfit(record.outfit) ? record.outfit : 'casual';
  const nation = isCharacterNation(record.nation) ? record.nation : null;
  const nationField = nation ? { nation } : {};
  let preset: CharacterPreset =
    record.preset === 'custom'
      ? 'custom'
      : isCharacterOutfit(record.preset)
        ? record.preset
        : outfit;
  // Ülke tiplemesi tek parça figürdür; özel (katmanlı) kombinle birlikte
  // saklanmaz, en son seçilen hazır kombine oturur.
  if (nation && preset === 'custom') preset = outfit;
  const rawLook: Partial<WardrobeLook> = {};
  for (const slot of WARDROBE_SLOTS) {
    const entry = record[slot];
    rawLook[slot] = typeof entry === 'string' ? entry : null;
  }
  const look = normalizeLook(gender, rawLook);
  if (preset !== 'custom') {
    return {
      v: 2,
      gender,
      preset,
      outfit: preset,
      ...PRESET_LOOKS[gender][preset],
      skin,
      ...faceField,
      ...nationField,
      ...flags,
    };
  }
  return { v: 2, gender, preset, outfit, ...look, skin, ...faceField, ...nationField, ...flags };
}

export function characterAsset(gender: CharacterGender, outfit: CharacterOutfit): CharacterAsset {
  return CHARACTER_ASSETS[`${gender}-${outfit}`] ?? CHARACTER_ASSETS[`${gender}-casual`];
}

/**
 * Hazır kombinlerde paket içi tek parça fotoğraf görseli mi çizilsin?
 * Varsayılan görünümde (ten: esmer, yüz: özgün/klasik) evet; canlı klip, poz
 * görselleri ve tek parça portre bu modda kullanılır. Kullanıcı ten rengini ya
 * da yüz ifadesini değiştirdiyse aynı kombin katmanlı görünümle (PRESET_LOOKS)
 * çizilir; böylece yüz ve ten hazır kombinlerde de çalışır. Özel kombin her
 * zaman katmanlıdır. Ülke tiplemesi seçiliyse ten/yüz/kombinden bağımsız
 * olarak her zaman tek parça figür çizilir (bkz. NATION_FIGURES).
 */
export type PhotoArtConfig = AvatarCharacterConfig & {
  preset: Exclude<CharacterPreset, 'custom'>;
};

/** Ülke tiplemesi figürü seçili mi? (Ten/yüz seçimini geçersiz kılar.) */
export function usesNationFigure(
  config: AvatarCharacterConfig | null | undefined
): config is AvatarCharacterConfig & { nation: CharacterNation } {
  return Boolean(config && isCharacterNation(config.nation));
}

export function usesPhotoArt(
  config: AvatarCharacterConfig | null | undefined
): config is PhotoArtConfig {
  if (!config) return false;
  if (usesNationFigure(config)) return true;
  if (config.preset === 'custom') return false;
  return resolveSkinTone(config.skin) === 'tan' && (!config.face || config.face === 'classic');
}

/** Hazır kombin veya ülke tiplemesi için tek parça şeffaf görsel; katmanlı çizilenlerde null. */
export function resolveCharacterAsset(config: AvatarCharacterConfig | null | undefined): CharacterAsset | null {
  if (!config || !usesPhotoArt(config)) return null;
  if (usesNationFigure(config)) {
    return NATION_FIGURES[`${config.nation}-${config.gender}`] ?? null;
  }
  return CHARACTER_ASSETS[`${config.gender}-${config.preset}`] ?? null;
}

/**
 * Özel kombinin tek parça figürde hangi hazır kombine karşılık geldiği:
 * üst giysinin türüne göre kapüşonlu / ceket / günlük figür seçilir. Özel
 * kombinde üst katman yoksa (temel manken) yine günlük figüre düşülür, ama
 * üşüyen temel manken `resolveFigureConfig` içinde ayrıca ele alınır.
 */
function customFigureOutfit(config: AvatarCharacterConfig): CharacterOutfit {
  const top = characterLook(config).top ?? '';
  if (top.includes('-hoodie-')) return 'hoodie';
  if (/-jacket-|-denim-|-bomber-|-puffer-|-cardigan-/.test(top)) return 'jacket';
  return 'casual';
}

/**
 * Profildeki figür yapılandırması: hazır kombinler tek parça gerçekçi figürle
 * (ve hazır poz görselleriyle) çizilir. Ten veya yüz değiştirilmiş hazır
 * kombinler de aynı figüre döner, çünkü o kombinin giysileri figürün kendisinde
 * gömülüdür; yalnız yüz/ten görünmez kalır.
 *
 * ÖZEL (katmanlı) kombin de profilde gerçekçi figüre eşlenir: üst giysi
 * kapüşonluysa kapüşonlu, ceket/mont türündeyse ceketli, diğerlerinde günlük
 * figür seçilir. Böylece kullanıcı hangi kombini giymiş olursa olsun profilde
 * gerçekçi fotoğraf figürü, gerçekçi hareketleri ve dokunuş tepkisini görür;
 * katmanlı manken yalnız "Beni giydir" / kombin düzenleme ekranında kalır.
 * Üşüyen temel manken (atlet/şort) figüre eşlenmez, null döner.
 */
export function resolveFigureConfig(
  config: AvatarCharacterConfig | null | undefined
): PhotoArtConfig | null {
  if (!config) return null;
  if (usesPhotoArt(config)) return config;
  if (isColdCharacter(config)) return null;
  const outfit = config.preset === 'custom' ? customFigureOutfit(config) : config.preset;
  const base = presetCharacter(config.gender, outfit);
  const figure: PhotoArtConfig = {
    ...base,
    preset: outfit,
    outfit,
    ...(config.keepPhoto === true ? { keepPhoto: true as const } : {}),
    ...(config.characterPortrait === true ? { characterPortrait: true as const } : {}),
  };
  return figure;
}

/**
 * Pankartı havaya kaldırmış poz görselleri (bkz. RaisedBannerAsset). Görseller
 * `assets/characters/raised/` altındadır; 1024 px yüksekliğe normalize edilmiş
 * şeffaf PNG'lerdir. Ölçüler görselden otomatik ölçülmüştür: çubuk merkezi ve
 * kalınlığı, yumrukların iç kenarları (kumaş iki yumruk arasına gerilir; kolların
 * arkasında kalıp yazıyı gizlemesin diye) ve saç tepesine boşluk.
 */
const RAISED_BANNER_ASSETS: Record<`${CharacterGender}-${CharacterOutfit}`, RaisedBannerAsset> = {
  'female-casual': {
    source: require('../../../assets/characters/raised/female-casual.png'),
    ratio: 655 / 1024,
    poleY: 0.0195,
    poleHalf: 0.0077,
    clothLeft: 0.2397,
    clothRight: 0.7863,
    gap: 0.1182,
    tilt: -0.1,
  },
  'female-hoodie': {
    source: require('../../../assets/characters/raised/female-hoodie.png'),
    ratio: 628 / 1024,
    poleY: 0.027,
    poleHalf: 0.0108,
    clothLeft: 0.242,
    clothRight: 0.7436,
    gap: 0.1273,
    tilt: 0.57,
  },
  'female-jacket': {
    source: require('../../../assets/characters/raised/female-jacket.png'),
    ratio: 650 / 1024,
    poleY: 0.0257,
    poleHalf: 0.0098,
    clothLeft: 0.2723,
    clothRight: 0.7477,
    gap: 0.1374,
    tilt: 0.72,
  },
  'male-casual': {
    source: require('../../../assets/characters/raised/male-casual.png'),
    ratio: 0.5957,
    poleY: 0.0259,
    poleHalf: 0.0064,
    clothLeft: 0.178,
    clothRight: 0.77,
    gap: 0.1591,
    tilt: 0.3,
  },
  'male-hoodie': {
    source: require('../../../assets/characters/raised/male-hoodie.png'),
    ratio: 0.59473,
    poleY: 0.032,
    poleHalf: 0.0067,
    clothLeft: 0.17,
    clothRight: 0.81,
    gap: 0.1058,
    tilt: 0.3,
  },
  'male-jacket': {
    source: require('../../../assets/characters/raised/male-jacket.png'),
    ratio: 0.47852,
    poleY: 0.0295,
    poleHalf: 0.0084,
    clothLeft: 0.22,
    clothRight: 0.75,
    gap: 0.1588,
    tilt: 0.26,
  },
};

/**
 * Pankartı havaya kaldırmış hazır kombin pozu; yalnızca tek karakterli hazır
 * kombinlerde vardır. Özel (katmanlı) kombinlerin katmanları yeniden
 * pozlanamadığı için null döner (onlarda eski önden tutma pankartı kullanılır).
 */
export function resolveBannerPose(
  config: AvatarCharacterConfig | null | undefined,
  pose: CharacterPose = 'single'
): RaisedBannerAsset | null {
  if (!config || pose !== 'single' || !usesPhotoArt(config)) return null;
  // Ülke tiplemesi figürlerinin kaldırılmış pankart pozu yoktur; pankart
  // perdesi karakterin arkasına asılır (bkz. ProfileHero).
  if (usesNationFigure(config)) return null;
  return RAISED_BANNER_ASSETS[`${config.gender}-${config.preset}`] ?? null;
}

/**
 * Pankartı yere bırakma (öne eğilme) pozu görselleri (bkz. BendBannerAsset).
 * Görseller `assets/characters/bend/` altındadır; kaldırılmış pozla AYNI dünya
 * ölçeğinde 1024 px yüksekliğe normalize edilmiş şeffaf PNG'lerdir (ayaklar
 * kaldırılmış pozdaki hattında olduğu için ikisi aynı kutuda üst üste geçişle
 * çizilir). `poleY/poleHalf/tilt`, görseldeki çıplak çubuğun yerini; `clothLeft/
 * clothRight` kumaşın asıldığı genişliği (çubuğun yumrukların dışında kalan orta
 * kısmı) verir. `ratio`, tuval genişliğinin 1024'e oranıdır (male-jacket'te çubuk
 * tuvalden taşmasın diye tuval simetrik genişletilmiştir).
 */
const BEND_BANNER_ASSETS: Record<`${CharacterGender}-${CharacterOutfit}`, BendBannerAsset> = {
  'female-casual': {
    source: require('../../../assets/characters/bend/female-casual.png'),
    ratio: 655 / 1024,
    poleY: 0.7979,
    poleHalf: 0.011,
    clothLeft: 0.3355,
    clothRight: 0.8355,
    tilt: -4.68,
  },
  'female-hoodie': {
    source: require('../../../assets/characters/bend/female-hoodie.png'),
    ratio: 628 / 1024,
    poleY: 0.8339,
    poleHalf: 0.0138,
    clothLeft: 0.2006,
    clothRight: 0.7006,
    tilt: -0.35,
  },
  'female-jacket': {
    source: require('../../../assets/characters/bend/female-jacket.png'),
    ratio: 650 / 1024,
    poleY: 0.8228,
    poleHalf: 0.0114,
    clothLeft: 0.2285,
    clothRight: 0.7285,
    tilt: -6.7,
  },
  'male-casual': {
    source: require('../../../assets/characters/bend/male-casual.png'),
    ratio: 610 / 1024,
    poleY: 0.8327,
    poleHalf: 0.0142,
    clothLeft: 0.1622,
    clothRight: 0.7542,
    tilt: -3.56,
  },
  'male-hoodie': {
    source: require('../../../assets/characters/bend/male-hoodie.png'),
    ratio: 609 / 1024,
    poleY: 0.8117,
    poleHalf: 0.0127,
    clothLeft: 0.2063,
    clothRight: 0.8463,
    tilt: 3.51,
  },
  'male-jacket': {
    source: require('../../../assets/characters/bend/male-jacket.png'),
    ratio: 530 / 1024,
    poleY: 0.8042,
    poleHalf: 0.0142,
    clothLeft: 0.2852,
    clothRight: 0.7752,
    tilt: 2.82,
  },
};

/**
 * Pankartı yere bırakma (öne eğilme) pozu; yalnızca tek karakterli hazır
 * kombinlerde vardır. Özel (katmanlı) kombinlerin katmanları yeniden
 * pozlanamadığı için null döner (onlarda pankart eski gibi kendiliğinden iner).
 */
export function resolveBendPose(
  config: AvatarCharacterConfig | null | undefined,
  pose: CharacterPose = 'single'
): BendBannerAsset | null {
  if (!config || pose !== 'single' || !usesPhotoArt(config)) return null;
  if (usesNationFigure(config)) return null;
  return BEND_BANNER_ASSETS[`${config.gender}-${config.preset}`] ?? null;
}

/**
 * Öpücük atma pozu görselleri (bkz. KissPoseAsset). Görseller
 * `assets/characters/kiss/` altındadır; yeşil perdeden kesilip 1024 px
 * yüksekliğe normalize edilmiş şeffaf PNG'lerdir. `kissX/kissY`, görseldeki
 * ele/dudağa bakılarak ölçülmüştür; uçuşan kalpler oradan doğar.
 */
const KISS_POSE_ASSETS: Record<`${CharacterGender}-${CharacterOutfit}`, KissPoseAsset> = {
  'female-casual': {
    source: require('../../../assets/characters/kiss/female-casual.png'),
    ratio: 346 / 1024,
    kissX: 0.35,
    kissY: 0.11,
  },
  'female-hoodie': {
    source: require('../../../assets/characters/kiss/female-hoodie.png'),
    ratio: 326 / 1024,
    kissX: 0.38,
    kissY: 0.115,
  },
  'female-jacket': {
    source: require('../../../assets/characters/kiss/female-jacket.png'),
    ratio: 346 / 1024,
    kissX: 0.34,
    kissY: 0.105,
  },
  'male-casual': {
    source: require('../../../assets/characters/kiss/male-casual.png'),
    ratio: 341 / 1024,
    kissX: 0.42,
    kissY: 0.19,
  },
  'male-hoodie': {
    source: require('../../../assets/characters/kiss/male-hoodie.png'),
    ratio: 350 / 1024,
    kissX: 0.45,
    kissY: 0.2,
  },
  'male-jacket': {
    source: require('../../../assets/characters/kiss/male-jacket.png'),
    ratio: 362 / 1024,
    kissX: 0.46,
    kissY: 0.21,
  },
};

/**
 * Öpücük atma pozu; yalnızca tek karakterli hazır kombinlerde vardır. Özel
 * (katmanlı) kombinlerin katmanları yeniden pozlanamadığı için null döner
 * (onlarda kalpler normal pozun üzerinden uçar).
 */
export function resolveKissPose(
  config: AvatarCharacterConfig | null | undefined,
  pose: CharacterPose = 'single'
): KissPoseAsset | null {
  if (!config || pose !== 'single' || !usesPhotoArt(config)) return null;
  if (usesNationFigure(config)) return null;
  return KISS_POSE_ASSETS[`${config.gender}-${config.preset}`] ?? null;
}

/** Canlı sahne yüksekliğine göre PNG/karakter ölçüleri (video ile aynı geometri). */
export function liveSubjectGeometry(height: number) {
  const charHeight = Math.round(height * CHARACTER_LIVE_SUBJECT_HEIGHT);
  // CharacterStage kökü zıplama payı ekler (height * 0.03); ayaklar aynı hizaya gelsin.
  const footer = Math.max(2, Math.round(charHeight * 0.03));
  const feetInset = Math.round(
    height * (1 - CHARACTER_LIVE_SUBJECT_TOP - CHARACTER_LIVE_SUBJECT_HEIGHT)
  );
  return { charHeight, footer, paddingBottom: Math.max(0, feetInset - footer) };
}

/** Havaya kaldırılmış pozda gövde boyunun ne kadarı telafi edilir (0..1 arası). */
const RAISED_BODY_RECOVERY = 0.5;

/**
 * Havaya kaldırılmış pozdaki görselin ekrandaki yüksekliği (dp). Poz görselinde
 * çubuk, boşluk ve gövde aynı kutuya sığdığı için gövde normalden bir miktar
 * küçük kalır; gövdeyi normale yaklaştırmak için görsel büyütülür. `fitHeight`
 * ayak hattından yukarı doğru kullanılabilir alan (sahnenin/kartın üst
 * sınırına kadar); görsel bu alandan taşmayacak biçimde sınırlanır. Kumaşın
 * yeri de aynı yükseklikten türetilir (bkz. raisedBannerGeometry).
 */
export function raisedImageHeight(
  charHeight: number,
  pose: RaisedBannerAsset,
  fitHeight: number
): number {
  // Gövde payı: saç tepesinden ayağa kadar olan kısım (pozdaki boy oranı).
  const bodyFrac = Math.max(0.62, 1 - (pose.poleY + pose.gap));
  const wanted = 1 + RAISED_BODY_RECOVERY * (1 / bodyFrac - 1);
  const fit = (Math.max(1, fitHeight) / Math.max(1, charHeight)) * 0.995;
  return Math.round(charHeight * Math.min(wanted, fit));
}

/** Hazır kombin yapılandırması (kart önizlemeleri, varsayılanlar). */
export function presetCharacter(gender: CharacterGender, outfit: CharacterOutfit): AvatarCharacterConfig {
  return {
    v: 2,
    gender,
    preset: outfit,
    outfit,
    ...PRESET_LOOKS[gender][outfit],
  };
}

/** Ülke tiplemesi yapılandırması (kart önizlemeleri, varsayılanlar). */
export function nationCharacter(
  gender: CharacterGender,
  nation: CharacterNation
): AvatarCharacterConfig {
  return { ...presetCharacter(gender, 'casual'), nation };
}

export function defaultCharacter(gender?: CharacterGender | null): AvatarCharacterConfig {
  return presetCharacter(gender === 'male' ? 'male' : 'female', 'casual');
}

/**
 * Daire portrenin kaynak görseldeki kare kırpma oranı (görsel yüksekliğine
 * göre): baş ve omuzları sıkıca çerçeveler.
 */
export const PORTRAIT_CROP_RATIO = 0.28;
const DEFAULT_PORTRAIT_FOCUS_X = 0.52;

export interface PortraitCrop {
  originX: number;
  originY: number;
  size: number;
}

/** Daire avatar için karakter görselinden kare portre kırpması (kaynak piksel). */
export function portraitCrop(
  width: number,
  height: number,
  focusX?: number
): PortraitCrop {
  const size = Math.max(1, Math.min(width, height, Math.round(height * PORTRAIT_CROP_RATIO)));
  const focus = focusX ?? DEFAULT_PORTRAIT_FOCUS_X;
  const originX = Math.round(Math.max(0, Math.min(width - size, width * focus - size / 2)));
  return { originX, originY: 0, size };
}

/**
 * Karakter önizlemesi daire içinde portre kırpmasıyla birebir aynı görünsün
 * diye tam boy görselin kutu içindeki yerleşimi (dp).
 */
export function portraitPreviewStyle(asset: CharacterAsset, box: number) {
  const ratio = asset.ratio;
  const size = PORTRAIT_CROP_RATIO;
  const focus = asset.portraitFocusX ?? DEFAULT_PORTRAIT_FOCUS_X;
  const originX = Math.max(0, Math.min(ratio - size, ratio * focus - size / 2));
  const scale = box / size;
  return {
    position: 'absolute' as const,
    width: ratio * scale,
    height: scale,
    left: -originX * scale,
    top: 0,
  };
}
