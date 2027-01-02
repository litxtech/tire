import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TrackReference } from '@livekit/react-native';
import { Platform } from 'react-native';
import {
  registerCallVideoEffects,
  syncCallVideoEffects,
} from '../../../modules/sigo-video-effects';
import {
  BUILTIN_CALL_EFFECTS,
  CALL_EFFECT_ID_PATTERN,
  resolveCallEffectLabel,
  serializeNativeEffectSpecs,
  type CallEffectPreset,
} from './effectCatalog';
import { getCallEffectCatalogSnapshot } from './callEffectCatalogStore';

/**
 * Goruntulu gorusme ici renk efektleri koprusu: secim/kalici saklama, native
 * efekt senkronizasyonu ve kamera parcasi kadraji. Katalogun kendisi
 * effectCatalog.ts + callEffectCatalogStore.ts icindedir (canli guncellenebilir).
 */
export type CallEffectId = string;
export type { CallEffectPreset } from './effectCatalog';

/** Eski isimle uyumluluk: yerlesik efekt listesi. */
export const CALL_EFFECTS = BUILTIN_CALL_EFFECTS;

export function isKnownCallEffect(
  value: unknown,
  presets: readonly CallEffectPreset[] = getCallEffectCatalogSnapshot().presets
): value is CallEffectId {
  return typeof value === 'string' && presets.some((preset) => preset.id === value);
}

/** dir: +1 sagdan sola kaydirma (sonraki), -1 tersi. */
export function cycleCallEffect(
  current: CallEffectId,
  dir: 1 | -1,
  presets: readonly CallEffectPreset[] = getCallEffectCatalogSnapshot().presets
): CallEffectId {
  if (presets.length === 0) return 'none';
  const index = Math.max(0, presets.findIndex((preset) => preset.id === current));
  const next = (index + dir + presets.length) % presets.length;
  return presets[next].id;
}

export function callEffectLabel(
  preset: CallEffectPreset,
  language: string,
  translate: Parameters<typeof resolveCallEffectLabel>[2]
): string {
  return resolveCallEffectLabel(preset, language, translate);
}

/** Yayinlanmis kamera parcasi icin RN MediaStreamTrack nesnesini ceker. */
export function cameraMediaStreamTrack(trackRef: TrackReference | undefined): object | null {
  const track = (
    trackRef?.publication as { track?: { mediaStreamTrack?: unknown } } | undefined
  )?.track;
  const mediaTrack = track?.mediaStreamTrack;
  return typeof mediaTrack === 'object' && mediaTrack !== null ? mediaTrack : null;
}

// Efektin uygulandigi yerel kamera parcalari. Efekt hic takilmamis bir parcaya
// 'none' icin native cagri yapilmaz; iOS koprusu her cagrida yakalayici
// delegesini degistirdiginden gereksiz dokunus yerel onizlemeyi bozma riski
// tasir.
const affectedTracks = new WeakSet<object>();

// Ayni katalog surumu icin native spec JSON'unu tekrar gondermemek uzere son
// senkronize imza. Canli katalog degistiginde (yeni efekt / guncel spec) imza
// degisir ve efekt uygulanmadan once native tarafa aktarilir.
let syncedSignature: string | null = null;

function ensureNativeSpecsSynced() {
  const presets = getCallEffectCatalogSnapshot().presets;
  const signature = presets
    .map((preset) => {
      const s = preset.spec;
      return `${preset.id}:${s.yScale},${s.yOffset},${s.uScale},${s.uOffset},${s.vScale},${s.vOffset},${s.gamma},${s.solarize},${s.posterize}`;
    })
    .join('|');
  if (signature === syncedSignature) return;
  syncCallVideoEffects(serializeNativeEffectSpecs(presets));
  // Eski native derlemede syncEffects yoksa her uygulamada tekrar denememek
  // icin yine de imzayi isaretleriz; yerlesik efektler eski adlarla calisir.
  syncedSignature = signature;
}

/**
 * Efekti kamera parcasinin native kadraj zincirine baglar.
 * Fork'un ozel API'si: MediaStreamTrack._setVideoEffects(names); `null`
 * Android'de isleyiciyi tamamen soker, iOS'ta bos zincire dusurur.
 * Native modul yoksa (Expo Go / eski derleme) false doner.
 */
export function applyCallEffect(mediaStreamTrack: object | null, effect: CallEffectId): boolean {
  if (!mediaStreamTrack) return false;
  if (!registerCallVideoEffects()) return false;
  const removing = effect === 'none';
  const presets = getCallEffectCatalogSnapshot().presets;
  if (!removing && !presets.some((preset) => preset.id === effect)) return false;
  const track = mediaStreamTrack as { _setVideoEffects?: (names: string[] | null) => void };
  if (typeof track._setVideoEffects !== 'function') return false;
  if (removing && !affectedTracks.has(mediaStreamTrack)) return false;
  if (!removing) ensureNativeSpecsSynced();
  try {
    // iOS fork yontemi nonnull NSArray bekler; bos dizi isleyiciyi soker.
    // Android null ile video isleyicisini tamamen kaldirir.
    const names = removing ? (Platform.OS === 'ios' ? [] : null) : [effect];
    track._setVideoEffects(names);
    if (removing) affectedTracks.delete(mediaStreamTrack);
    else affectedTracks.add(mediaStreamTrack);
    return true;
  } catch {
    return false;
  }
}

const EFFECT_KEY_PREFIX = 'six7.callFx.v1.';
const HINT_KEY = 'six7.callFx.hint.v1';

export async function loadStoredCallEffect(userId: string | null): Promise<CallEffectId | null> {
  try {
    const raw = await AsyncStorage.getItem(EFFECT_KEY_PREFIX + (userId ?? 'anon'));
    return typeof raw === 'string' && CALL_EFFECT_ID_PATTERN.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function storeCallEffect(userId: string | null, effect: CallEffectId): void {
  void AsyncStorage.setItem(EFFECT_KEY_PREFIX + (userId ?? 'anon'), effect).catch(() => undefined);
}

export async function hasSeenCallEffectHint(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(HINT_KEY)) === '1';
  } catch {
    return true;
  }
}

export function markCallEffectHintSeen(): void {
  void AsyncStorage.setItem(HINT_KEY, '1').catch(() => undefined);
}
