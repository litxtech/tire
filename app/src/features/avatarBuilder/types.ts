import type { ImageSourcePropType } from 'react-native';
import type { TranslationKey } from '@/i18n';
import type { FaceExpression, SkinTone } from './appearance';

/** Karakter avatarının profil alanlarında saklanan yapılandırması. */
export type CharacterGender = 'female' | 'male';
export type CharacterOutfit = 'casual' | 'hoodie' | 'jacket';
/** Hazır kombinler veya katmanlı "özel" kombin. */
export type CharacterPreset = CharacterOutfit | 'custom';
/**
 * Ülke tiplemeleri: profil figürü o ülkenin hazır tek parça figürüyle çizilir
 * (yüz, saç, ten ve kıyafet tek görselde birlikte gelir).
 */
export type CharacterNation = 'tr' | 'cn' | 'jp' | 'in' | 'ru' | 'ng' | 've' | 'co';
/** Katmanlı gardırop bölümleri. */
export type WardrobeSlot = 'top' | 'bottom' | 'shoes' | 'slippers' | 'hair' | 'beard';
/** Bölüm başına seçilen parça kimliği; null = temel görünüm (atlet, şort, temel saç...). */
export type WardrobeLook = Record<WardrobeSlot, string | null>;

export interface AvatarCharacterConfig extends WardrobeLook {
  /** Şema sürümü; v1 (outfit) kayıtları okunurken v2'ye dönüştürülür. */
  v: 2;
  gender: CharacterGender;
  /**
   * 'casual' | 'hoodie' | 'jacket' → özgün tek parça görsel ve canlı klip.
   * 'custom' → temel manken + seçilen katmanlar (üst, alt, ayakkabı/terlik,
   * saç, sakal) üst üste çizilir.
   */
  preset: CharacterPreset;
  /** En son seçilen hazır kombin; özel moddan hazır kombine dönüşte ve
   * cinsiyet değişiminde başlangıç görünümü olarak kullanılır. */
  outfit: CharacterOutfit;
  /** Ten rengi (özel görünümde manken ve katman tenleri bu tona boyanır). */
  skin?: SkinTone;
  /** Yüz ifadesi (özel görünümde temel yüzün yerine yama çizilir). */
  face?: FaceExpression;
  /**
   * Ülke tiplemesi; seçiliyse profil figürü hazır kombin yerine o ülkenin hazır
   * figüründen çizilir. Yoksa klasik kombin / özel görünüm kullanılır.
   */
  nation?: CharacterNation;
  /**
   * Kullanıcının kendi yüklediği profil resmi (`profiles.avatar_url`) korunuyor.
   * Karakter kaydı portre yükleyip avatarı ezmez; yalnızca resmi olmayan
   * hesaplarda karakter portresi daire avatarlara yazılır. Kayıtla birlikte
   * saklanır ki sonraki karakter düzenlemeleri de resmi korumaya devam etsin.
   */
  keepPhoto?: boolean;
  /**
   * Daire avatar (`profiles.avatar_url`) uygulamanın ürettiği karakter
   * portresidir; kullanıcı fotoğrafı değildir. Karakter değişince portre
   * güvenle yenilenebilir. Kullanıcı fotoğraf yüklediğinde `keepPhoto`
   * işaretlenir ve bu alan kaldırılır.
   */
  characterPortrait?: boolean;
}

/**
 * Pankartı havaya kaldırmış poz: hazır kombinler için üretilmiş şeffaf görsel
 * (iki kol yukarıda, yumruklar bir ahşap çubuğu sıkıca kavramış, giysi etekleri
 * kol kalkınca hafifçe yukarı kaymış) ve çubuğun/kumaşın yerini veren ölçüler.
 * Ölçüler ölçüm betiğiyle görselden otomatik çıkarılmıştır; kumaş bu ölçülere
 * göre çubuğun ardına, saç tepesine kadar gerilir.
 */
export interface RaisedBannerAsset extends CharacterAsset {
  /** Çubuğun dikey merkezi (görsel yüksekliğine göre, üstten 0..1). */
  poleY: number;
  /** Çubuğun yarı kalınlığı (görsel yüksekliğine göre). */
  poleHalf: number;
  /** Kumaşın sol/sağ kenarının görsel genişliğine oranı (0..1); iki yumruğun iç kenarları. */
  clothLeft: number;
  clothRight: number;
  /** Çubuk merkezinden saç tepesine kadar boşluk (görsel yüksekliğine göre). */
  gap: number;
  /** Çubuğun eğimi (derece; sağ uç aşağı doğru pozitif). */
  tilt: number;
}

/**
 * Pankartı yere bırakma (öne eğilme) pozu: hazır kombinler için üretilmiş şeffaf
 * görsel (belden öne eğilmiş, iki eliyle çubuğu ayak bileği hizasında tutuyor,
 * çubuk çıplak). Görsel, kaldırılmış pozla AYNI dünya ölçeğindedir: 1024 px
 * yükseklik, ayaklar kaldırılmış pozdaki hattında; ikisi aynı kutuda üst üste
 * geçişle çizilir. Ölçüler görselden otomatik çıkarılmıştır: çubuğun dikey
 * merkezi/kalınlığı/eğimi ve kumaşın asıldığı genişlik (çubuğun orta kısmı,
 * yumrukların dışında kalacak kadar geniş).
 */
export interface BendBannerAsset extends CharacterAsset {
  /** Çubuğun dikey merkezi (görsel yüksekliğine göre, üstten 0..1). */
  poleY: number;
  /** Çubuğun yarı kalınlığı (görsel yüksekliğine göre). */
  poleHalf: number;
  /** Kumaşın sol/sağ kenarının görsel genişliğine oranı (0..1). */
  clothLeft: number;
  clothRight: number;
  /** Çubuğun eğimi (derece; sağ uç aşağı doğru pozitif). */
  tilt: number;
}

/**
 * Öpücük atma pozu: hazır kombinler için üretilmiş şeffaf görsel (bir el
 * dudaklara götürülmüş, dudaklar büzülmüş) ve uçuşan kalplerin doğduğu nokta.
 * Görsel, normal karakterle aynı boyda ve ayak hizasında çizilir; yalnızca
 * ziyaret karşılamasında kısa süreliğine gösterilir (bkz. ProfileHero).
 */
export interface KissPoseAsset extends CharacterAsset {
  /** Öpücüğün çıktığı nokta: el/dudak hizası (görsel genişlik/yüksekliğine göre 0..1). */
  kissX: number;
  kissY: number;
}

export interface CharacterAsset {
  source: ImageSourcePropType;
  /** Genişlik / yükseklik oranı (şeffaf görselin gerçek oranı). */
  ratio: number;
  /** Daire portre kırpmasında başın yatay merkezi (0..1, genişliğe göre). */
  portraitFocusX?: number;
}

/**
 * Canlı karakter klibi: karakterin doğal nefes/blink hareketleriyle
 * canlandığı kısa, sessiz döngü (paket içi mp4). Tüm klipler aynı kompozisyonla
 * üretilir: 9:16 kare, karakter ortada ayakta, pastel zemin.
 */
export interface CharacterClip {
  source: number;
  /** Klip karesinin genişlik / yükseklik oranı. */
  ratio: number;
}

export interface OutfitOption {
  id: CharacterOutfit;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
}

export interface GenderOption {
  id: CharacterGender;
  labelKey: TranslationKey;
  icon: 'female' | 'male';
}

export interface NationOption {
  id: CharacterNation;
  labelKey: TranslationKey;
}

/** Şeffaf arka planlı poz; Sevgili (sarılma) tek parça görseldir. */
export type CharacterPose = 'single' | 'couple';
