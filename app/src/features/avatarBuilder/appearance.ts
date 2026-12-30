import type { ImageSourcePropType } from 'react-native';
import type { TranslationKey } from '@/i18n';
import {
  FACE_PATCHES,
  SKIN_BASE,
  TONE_OVERLAYS,
  type FacePatch,
  type ToneOverlay,
} from './appearance.generated';
import type { CharacterGender, CharacterPreset } from './types';

/** Karakterin ten rengi. */
export type SkinTone = 'fair' | 'light' | 'tan' | 'brown' | 'deep';
/** Yüz ifadesi; 'classic' özgün manken yüzüdür. */
export type FaceExpression = 'classic' | 'cute' | 'happy' | 'wink' | 'shy';
/** Yamayla çizilen ifadeler ('classic' taban yüzün kendisidir). */
export type PatchFace = Exclude<FaceExpression, 'classic'>;

export const SKIN_TONES: readonly SkinTone[] = ['fair', 'light', 'tan', 'brown', 'deep'];
/** Varsayılan ten: özgün mankenin esmer tonu. */
export const DEFAULT_SKIN_TONE: SkinTone = 'tan';
export const SKIN_TONE_SWATCHES: Record<SkinTone, string> = {
  fair: '#FAD8C2',
  light: '#F1BF9B',
  tan: '#E4A172',
  brown: '#B67A54',
  deep: '#80543A',
};
export const SKIN_TONE_LABEL_KEYS: Record<SkinTone, TranslationKey> = {
  fair: 'character.skin.fair',
  light: 'character.skin.light',
  tan: 'character.skin.tan',
  brown: 'character.skin.brown',
  deep: 'character.skin.deep',
};

/** Yüz sekmisindeki sıra: sevimli (varsayılan) başta, klasik sona doğru. */
export const FACE_EXPRESSIONS: readonly FaceExpression[] = ['cute', 'classic', 'happy', 'wink', 'shy'];
/** Varsayılan ifade: sevimli yüz (iri parlak gözler, yumuşak gülümseme). */
export const DEFAULT_FACE: FaceExpression = 'cute';
export const FACE_LABEL_KEYS: Record<FaceExpression, TranslationKey> = {
  classic: 'character.face.classic',
  cute: 'character.face.cute',
  happy: 'character.face.happy',
  wink: 'character.face.wink',
  shy: 'character.face.shy',
};

export function isSkinTone(value: unknown): value is SkinTone {
  return typeof value === 'string' && (SKIN_TONES as readonly string[]).includes(value);
}

export function isFaceExpression(value: unknown): value is FaceExpression {
  return typeof value === 'string' && (FACE_EXPRESSIONS as readonly string[]).includes(value);
}

/** Kayıttaki değeri geçerli tona çevirir; yoksa varsayılan (esmer) döner. */
export function resolveSkinTone(value: unknown): SkinTone {
  return isSkinTone(value) ? value : DEFAULT_SKIN_TONE;
}

/** Kayıttaki değeri geçerli ifadeye çevirir; yoksa varsayılan (sevimli) döner. */
export function resolveFace(value: unknown): FaceExpression {
  return isFaceExpression(value) ? value : DEFAULT_FACE;
}

/**
 * Yüz ifadesini kombin türüne göre çözer: özel kombinin varsayılanı sevimli
 * yüzdür; hazır kombinlerin özgün görselindeki yüz 'classic' kabul edilir.
 */
export function resolveConfigFace(preset: CharacterPreset, value: unknown): FaceExpression {
  if (isFaceExpression(value)) return value;
  return preset === 'custom' ? DEFAULT_FACE : 'classic';
}

/** Seçilen tona göre temel manken görseli. */
export function skinBaseSource(gender: CharacterGender, tone: SkinTone): ImageSourcePropType {
  return SKIN_BASE[gender][tone];
}

/**
 * Bir katman görselinin (saç, üst, alt...) içindeki ten bölgelerini seçilen
 * tona boyayan saydam kaplama. 'tan' tonunda kaplama gerekmez (özgün renk).
 */
export function toneOverlayFor(
  tone: SkinTone,
  layerSource: ImageSourcePropType
): ToneOverlay | null {
  if (tone === 'tan') return null;
  const map = TONE_OVERLAYS[tone];
  const key = typeof layerSource === 'number' ? layerSource : Number(layerSource);
  return Number.isFinite(key) ? (map.get(key) ?? null) : null;
}

/** Yüz ifadesi yaması (klasik yüzde null). Saç/sakal katmanlarının altına çizilir. */
export function facePatchFor(
  gender: CharacterGender,
  face: FaceExpression,
  tone: SkinTone
): FacePatch | null {
  if (face === 'classic') return null;
  return FACE_PATCHES[gender][face][tone] ?? null;
}
