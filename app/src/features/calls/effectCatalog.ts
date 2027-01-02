import type { TranslationKey } from '@/i18n';

/**
 * Goruntulu gorusme kamera efektleri katalogu.
 *
 * Efektlerin gercek gorunumu native tarafta (Android: ColorLutProcessor,
 * iOS: SigoCIProcessor) ayni `CallEffectSpec` matematigi ile uretilir. Boylece
 * yeni bir efekt uygulama guncellemesi olmadan canli katalogdan eklenebilir:
 * JS spec'i native modullere `syncEffects` ile aktarir, galeri ve gorusme
 * kaydirma listesi ayni katalogu paylasir.
 */
export type CallEffectCategory = 'warm' | 'cool' | 'vivid' | 'mono' | 'retro' | 'creative';
export type CallEffectCategoryFilter = 'all' | CallEffectCategory;

export const CALL_EFFECT_CATEGORY_FILTERS: readonly CallEffectCategoryFilter[] = [
  'all',
  'warm',
  'cool',
  'vivid',
  'mono',
  'retro',
  'creative',
];

export const CALL_EFFECT_CATEGORIES: readonly CallEffectCategory[] = [
  'warm',
  'cool',
  'vivid',
  'mono',
  'retro',
  'creative',
];

export interface CallEffectSpec {
  yScale: number;
  yOffset: number;
  uScale: number;
  uOffset: number;
  vScale: number;
  vOffset: number;
  /** Y parlakligi icin gama (1 = kapali). */
  gamma: number;
  /** Y degeri bu esigin ustundeyse 255 - deger (0 = kapali). */
  solarize: number;
  /** Y duzleminde basamak sayisi (0 = kapali, 2..16). */
  posterize: number;
}

export interface CallEffectPreset {
  id: string;
  /** Yerlesik efektler icin i18n anahtari; canli katalogdan gelenlerde yok. */
  labelKey?: TranslationKey;
  /** Canli katalogdan gelen coklu dil etiketleri. */
  labels?: Readonly<Record<string, string>>;
  /** Tek dil etiketi (etiket haritasi yoksa yedek). */
  label?: string;
  category: CallEffectCategory;
  /** HUD'daki kucuk renk numunesi. */
  swatch: string;
  /** Galeri kartindaki ust->alt renk gecisi. */
  preview: readonly [string, string];
  spec: CallEffectSpec;
  builtin: boolean;
  isNew?: boolean;
}

export interface CallEffectCatalogItem {
  id: string;
  hidden?: boolean;
  category?: CallEffectCategory;
  label?: string;
  labels?: Record<string, string>;
  spec?: CallEffectSpec;
  swatch?: string;
  preview?: [string, string];
  isNew?: boolean;
}

export interface CallEffectCatalogPayload {
  version: number;
  updatedAt: string | null;
  updatedBy?: string | null;
  effects: CallEffectCatalogItem[];
}

export const CALL_EFFECT_SPEC_DEFAULT: CallEffectSpec = {
  yScale: 1,
  yOffset: 0,
  uScale: 1,
  uOffset: 0,
  vScale: 1,
  vOffset: 0,
  gamma: 1,
  solarize: 0,
  posterize: 0,
};

export const CALL_EFFECT_ID_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;
const MAX_REMOTE_EFFECTS = 200;
const MAX_LABELS = 30;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeCallEffectSpec(raw: unknown): CallEffectSpec | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const coreKeys = ['yScale', 'yOffset', 'uScale', 'uOffset', 'vScale', 'vOffset'];
  if (!coreKeys.some((key) => typeof source[key] === 'number' && Number.isFinite(source[key]))) {
    return null;
  }
  const read = (key: string, fallback: number) => {
    const value = source[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  };
  let solarize = Math.round(clamp(read('solarize', 0), 0, 255));
  if (solarize < 1) solarize = 0;
  let posterize = Math.round(clamp(read('posterize', 0), 0, 16));
  if (posterize < 2) posterize = 0;
  return {
    yScale: clamp(read('yScale', 1), -2.5, 3),
    yOffset: clamp(read('yOffset', 0), -255, 255),
    uScale: clamp(read('uScale', 1), -2.5, 3),
    uOffset: clamp(read('uOffset', 0), -255, 255),
    vScale: clamp(read('vScale', 1), -2.5, 3),
    vOffset: clamp(read('vOffset', 0), -255, 255),
    gamma: clamp(read('gamma', 1), 0.3, 3),
    solarize,
    posterize,
  };
}

function specFrom(
  yScale: number,
  yOffset: number,
  uScale: number,
  uOffset: number,
  vScale: number,
  vOffset: number,
  extra: Partial<Pick<CallEffectSpec, 'gamma' | 'solarize' | 'posterize'>> = {}
): CallEffectSpec {
  return {
    yScale,
    yOffset,
    uScale,
    uOffset,
    vScale,
    vOffset,
    gamma: extra.gamma ?? 1,
    solarize: extra.solarize ?? 0,
    posterize: extra.posterize ?? 0,
  };
}

export function callEffectLabelKey(id: string): TranslationKey {
  return `calls.fx.${id}` as TranslationKey;
}

function applyLumaTransform(value: number, spec: CallEffectSpec): number {
  const base = 128 * (1 - spec.yScale) + spec.yOffset;
  let out = clamp(Math.round(value * spec.yScale + base), 0, 255);
  if (spec.gamma !== 1) {
    out = 255 * Math.pow(clamp(out / 255, 0, 1), spec.gamma);
  }
  if (spec.solarize > 0 && out >= spec.solarize) {
    out = 255 - out;
  }
  if (spec.posterize >= 2) {
    const levels = spec.posterize - 1;
    out = Math.round((out * levels) / 255) * (255 / levels);
  }
  return clamp(Math.round(out), 0, 255);
}

function transformSample(spec: CallEffectSpec, r: number, g: number, b: number): string {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const u = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const v = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const y2 = applyLumaTransform(y, spec);
  const u2 = clamp(u * spec.uScale + 128 * (1 - spec.uScale) + spec.uOffset, 0, 255);
  const v2 = clamp(v * spec.vScale + 128 * (1 - spec.vScale) + spec.vOffset, 0, 255);
  const rr = clamp(Math.round(y2 + 1.402 * (v2 - 128)), 0, 255);
  const gg = clamp(Math.round(y2 - 0.344136 * (u2 - 128) - 0.714136 * (v2 - 128)), 0, 255);
  const bb = clamp(Math.round(y2 + 1.772 * (u2 - 128)), 0, 255);
  return `#${[rr, gg, bb].map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

export function paletteFromSpec(spec: CallEffectSpec): {
  swatch: string;
  preview: readonly [string, string];
} {
  return {
    swatch: transformSample(spec, 214, 164, 138),
    preview: [transformSample(spec, 244, 206, 174), transformSample(spec, 58, 78, 112)],
  };
}

function isValidHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_PATTERN.test(value.trim());
}

function normalizeLabels(raw: unknown, singleLabel?: unknown): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    let count = 0;
    for (const [code, value] of Object.entries(raw as Record<string, unknown>)) {
      if (count >= MAX_LABELS) break;
      if (!LANGUAGE_CODE_PATTERN.test(code)) continue;
      if (typeof value !== 'string') continue;
      const trimmed = value.trim().slice(0, 80);
      if (!trimmed) continue;
      out[code] = trimmed;
      count += 1;
    }
  }
  if (Object.keys(out).length === 0 && typeof singleLabel === 'string' && singleLabel.trim()) {
    out.en = singleLabel.trim().slice(0, 80);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function isCategory(value: unknown): value is CallEffectCategory {
  return typeof value === 'string' && (CALL_EFFECT_CATEGORIES as readonly string[]).includes(value);
}

/** Sunucudan gelen efekt kaydini guvenli bicimde normalize eder. */
export function sanitizeCatalogItem(raw: unknown): CallEffectCatalogItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const id = typeof source.id === 'string' ? source.id.trim() : '';
  if (!CALL_EFFECT_ID_PATTERN.test(id) || id === 'none') return null;
  const hidden = source.hidden === true || source.enabled === false;
  if (hidden) return { id, hidden: true };
  const spec = normalizeCallEffectSpec(source.spec) ?? undefined;
  const labels = normalizeLabels(source.labels, source.label);
  const label = typeof source.label === 'string' && source.label.trim()
    ? source.label.trim().slice(0, 80)
    : undefined;
  const category = isCategory(source.category) ? source.category : undefined;
  const swatch = isValidHex(source.swatch) ? source.swatch.trim() : undefined;
  let preview: [string, string] | undefined;
  if (
    Array.isArray(source.preview) &&
    source.preview.length === 2 &&
    isValidHex(source.preview[0]) &&
    isValidHex(source.preview[1])
  ) {
    preview = [source.preview[0].trim(), source.preview[1].trim()];
  }
  if (!spec && !labels && !label && !category && !swatch && !preview) return null;
  return {
    id,
    ...(category ? { category } : {}),
    ...(label ? { label } : {}),
    ...(labels ? { labels } : {}),
    ...(spec ? { spec } : {}),
    ...(swatch ? { swatch } : {}),
    ...(preview ? { preview } : {}),
    ...(source.isNew === true ? { isNew: true } : {}),
  };
}

export function sanitizeCatalogPayload(raw: unknown): CallEffectCatalogPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const version =
    typeof source.version === 'number' && Number.isFinite(source.version)
      ? Math.max(0, Math.floor(source.version))
      : 0;
  const updatedAt = typeof source.updatedAt === 'string' ? source.updatedAt : null;
  const updatedBy = typeof source.updatedBy === 'string' ? source.updatedBy : null;
  const effects: CallEffectCatalogItem[] = [];
  if (Array.isArray(source.effects)) {
    for (const item of source.effects.slice(0, MAX_REMOTE_EFFECTS)) {
      const sanitized = sanitizeCatalogItem(item);
      if (sanitized) effects.push(sanitized);
    }
  }
  return { version, updatedAt, ...(updatedBy ? { updatedBy } : {}), effects };
}

function buildBuiltin(
  id: string,
  category: CallEffectCategory,
  spec: CallEffectSpec,
  preview?: readonly [string, string],
  swatch?: string
): CallEffectPreset {
  const palette = paletteFromSpec(spec);
  return {
    id,
    labelKey: callEffectLabelKey(id),
    category,
    swatch: swatch ?? palette.swatch,
    preview: preview ?? palette.preview,
    spec,
    builtin: true,
    ...(id === 'none' ? {} : {}),
  };
}

/** Yerlesik 60 efekt (none + 12 eski + 47 yeni). Siralama kaydirma sirasidir. */
export const BUILTIN_CALL_EFFECTS: readonly CallEffectPreset[] = [
  {
    id: 'none',
    labelKey: callEffectLabelKey('none'),
    category: 'creative',
    swatch: '#8A8A8A',
    preview: ['#5B6B7A', '#2A3540'],
    spec: CALL_EFFECT_SPEC_DEFAULT,
    builtin: true,
  },
  buildBuiltin('warm', 'warm', specFrom(1.03, 4, 1.0, -10, 1.06, 10), ['#FFC98A', '#8A4A1E'], '#FF9F45'),
  buildBuiltin('cool', 'cool', specFrom(1.03, 2, 1.08, 10, 1.0, -10), ['#A9D8FF', '#1E3A6B'], '#4FA8FF'),
  buildBuiltin('vivid', 'vivid', specFrom(1.12, -10, 1.42, 0, 1.42, 0), ['#FF8FCB', '#C21E7A'], '#FF4FA3'),
  buildBuiltin('pastel', 'vivid', specFrom(0.86, 18, 0.52, 0, 0.52, 0), ['#F0E4FF', '#C7B0E8'], '#D8C7F0'),
  buildBuiltin('mono', 'mono', specFrom(1.1, -10, 0, 0, 0, 0), ['#9A9A9A', '#141414'], '#111111'),
  buildBuiltin('cinema', 'retro', specFrom(1.16, -16, 0.86, 3, 0.86, -5), ['#D8B98A', '#3A2A18'], '#B08A5A'),
  buildBuiltin('golden', 'warm', specFrom(1.06, 8, 0.94, -16, 1.12, 18), ['#FFE6A3', '#C98A2E'], '#FFC64D'),
  buildBuiltin('noir', 'mono', specFrom(1.38, -42, 0, 0, 0, 0), ['#6A6A78', '#050508'], '#2E2E38'),
  buildBuiltin('retro', 'retro', specFrom(0.94, 12, 0.78, 8, 0.88, -6), ['#E4C79A', '#8A6A4A'], '#C9A26B'),
  buildBuiltin('neon', 'creative', specFrom(1.18, -8, 1.78, 0, 1.78, 0), ['#B98CFF', '#2A0A4A'], '#FF36D9'),
  buildBuiltin('ice', 'cool', specFrom(1.04, 6, 1.22, 14, 0.92, -12), ['#D6F4FF', '#3E86B8'], '#9FE8FF'),
  buildBuiltin('soft', 'vivid', specFrom(0.92, 16, 0.66, 0, 0.66, 0), ['#FBE6EF', '#D9AEC2'], '#F3D7E3'),

  // Sicak tonlar
  buildBuiltin('sunset', 'warm', specFrom(1.04, 2, 0.92, -14, 1.14, 14)),
  buildBuiltin('sunrise', 'warm', specFrom(1.03, 10, 0.9, -10, 1.1, 10)),
  buildBuiltin('autumn', 'warm', specFrom(1.02, 2, 0.85, -10, 1.0, 8)),
  buildBuiltin('honey', 'warm', specFrom(1.05, 8, 0.94, -12, 1.1, 16)),
  buildBuiltin('amber', 'warm', specFrom(1.04, 0, 0.82, -14, 1.12, 20)),
  buildBuiltin('peach', 'warm', specFrom(0.96, 12, 0.82, -8, 1.06, 12)),
  buildBuiltin('coral', 'warm', specFrom(1.04, 2, 0.98, -6, 1.22, 12)),
  buildBuiltin('rosegold', 'warm', specFrom(0.98, 10, 0.84, 2, 1.12, 10)),

  // Soguk tonlar
  buildBuiltin('ocean', 'cool', specFrom(1.03, 2, 1.18, 6, 0.9, -10)),
  buildBuiltin('arctic', 'cool', specFrom(1.02, 8, 1.18, 12, 0.88, -12)),
  buildBuiltin('steel', 'cool', specFrom(1.06, -4, 0.82, 12, 0.82, -10)),
  buildBuiltin('mint', 'cool', specFrom(0.98, 10, 1.12, 8, 0.92, -8)),
  buildBuiltin('aqua', 'cool', specFrom(1.02, 4, 1.24, 10, 0.9, -8)),
  buildBuiltin('lavender', 'cool', specFrom(0.96, 12, 0.72, 6, 1.04, 10)),
  buildBuiltin('twilight', 'cool', specFrom(0.94, -2, 1.02, 10, 1.06, 8)),
  buildBuiltin('midnight', 'cool', specFrom(1.12, -26, 0.95, 10, 1.05, 6)),

  // Canli / doygun tonlar
  buildBuiltin('electric', 'vivid', specFrom(1.1, -8, 1.62, 4, 1.58, 6)),
  buildBuiltin('candy', 'vivid', specFrom(0.96, 14, 1.12, 4, 1.38, 8)),
  buildBuiltin('blossom', 'vivid', specFrom(0.94, 14, 0.78, 0, 1.06, 8)),
  buildBuiltin('berry', 'vivid', specFrom(1.0, 0, 1.02, 4, 1.3, 14)),
  buildBuiltin('lemon', 'vivid', specFrom(1.06, 12, 0.92, -16, 0.96, 6)),
  buildBuiltin('citrus', 'vivid', specFrom(1.08, 10, 0.96, -14, 1.06, 8)),
  buildBuiltin('crimson', 'vivid', specFrom(1.04, 0, 0.84, -6, 1.28, 16)),
  buildBuiltin('emerald', 'vivid', specFrom(1.02, 2, 0.96, 6, 0.78, -10)),
  buildBuiltin('forest', 'vivid', specFrom(0.96, -4, 0.86, 4, 0.72, -8)),

  // Siyah-beyaz / tonlu mono
  buildBuiltin('sepia', 'mono', specFrom(1.04, 6, 0, -16, 0, 16)),
  buildBuiltin('charcoal', 'mono', specFrom(1.16, -18, 0.12, 2, 0.12, -2)),
  buildBuiltin('silver', 'mono', specFrom(0.9, 16, 0.08, 0, 0.08, 0)),
  buildBuiltin('graphite', 'mono', specFrom(1.22, -22, 0.05, 0, 0.05, 0)),
  buildBuiltin('ink', 'mono', specFrom(1.55, -56, 0, 0, 0, 0)),

  // Retro / film
  buildBuiltin('vintage', 'retro', specFrom(0.9, 10, 0.72, -4, 0.82, 6)),
  buildBuiltin('faded', 'retro', specFrom(0.84, 20, 0.78, 0, 0.78, 0)),
  buildBuiltin('washed', 'retro', specFrom(0.82, 32, 0.62, 0, 0.62, 0)),
  buildBuiltin('polaroid', 'retro', specFrom(0.92, 16, 0.7, 4, 0.76, 2)),
  buildBuiltin('dramatic', 'retro', specFrom(1.32, -34, 0.88, 0, 0.88, 0)),
  buildBuiltin('dreamy', 'retro', specFrom(0.88, 22, 0.56, 2, 0.6, 6)),

  // Yaratici
  buildBuiltin('cyberpunk', 'creative', specFrom(1.18, -12, 1.5, 6, 1.25, 16)),
  buildBuiltin('vaporwave', 'creative', specFrom(0.94, 12, 1.18, 8, 1.38, 18)),
  buildBuiltin('infrared', 'creative', specFrom(1.08, 0, 0.65, 6, 1.55, 18)),
  buildBuiltin('negative', 'creative', specFrom(-1, -1, -1, -1, -1, -1)),
  buildBuiltin('poster', 'creative', specFrom(1.1, -8, 1.25, 0, 1.25, 0, { posterize: 4 })),
  buildBuiltin('solar', 'creative', specFrom(1.06, -4, 1.15, 0, 1.15, 0, { solarize: 176 })),
  buildBuiltin('comic', 'creative', specFrom(1.3, -28, 1.3, 0, 1.3, 0, { posterize: 3 })),
  buildBuiltin('matrix', 'creative', specFrom(1.06, -4, 0, -18, 0, -22)),
  buildBuiltin('night', 'creative', specFrom(1.08, -18, 0.9, 10, 1.02, -4, { gamma: 1.15 })),
  buildBuiltin('daylight', 'creative', specFrom(1.0, 8, 1.08, 0, 1.08, 0)),
  buildBuiltin('glow', 'creative', specFrom(0.94, 18, 0.72, -2, 0.76, 4, { gamma: 0.9 })),
];

const BUILTIN_BY_ID = new Map(BUILTIN_CALL_EFFECTS.map((preset) => [preset.id, preset]));

function specsEqual(a: CallEffectSpec, b: CallEffectSpec): boolean {
  return (
    a.yScale === b.yScale &&
    a.yOffset === b.yOffset &&
    a.uScale === b.uScale &&
    a.uOffset === b.uOffset &&
    a.vScale === b.vScale &&
    a.vOffset === b.vOffset &&
    a.gamma === b.gamma &&
    a.solarize === b.solarize &&
    a.posterize === b.posterize
  );
}

/**
 * Yerlesik katalog ile canli katalogu birlestirir.
 * Canli kayit yerlesik efekti guncelleyebilir, gizleyebilir veya yeni efekt
 * ekleyebilir. 'none' her zaman korunur ve ilk sirada kalir.
 */
export function mergeCallEffectCatalog(
  remote: readonly CallEffectCatalogItem[] | null | undefined
): CallEffectPreset[] {
  const map = new Map<string, CallEffectPreset>();
  for (const preset of BUILTIN_CALL_EFFECTS) map.set(preset.id, preset);
  const remoteOrder: string[] = [];

  for (const item of remote ?? []) {
    if (!CALL_EFFECT_ID_PATTERN.test(item.id) || item.id === 'none') continue;
    if (item.hidden) {
      map.delete(item.id);
      continue;
    }
    const builtin = BUILTIN_BY_ID.get(item.id);
    if (!builtin && !item.spec) continue;
    if (!map.has(item.id) && !remoteOrder.includes(item.id)) remoteOrder.push(item.id);
    const spec = item.spec ?? builtin?.spec ?? CALL_EFFECT_SPEC_DEFAULT;
    const specChanged = builtin ? !specsEqual(spec, builtin.spec) : true;
    const palette = specChanged || !builtin ? paletteFromSpec(spec) : null;
    const preset: CallEffectPreset = {
      id: item.id,
      ...(builtin?.labelKey ? { labelKey: builtin.labelKey } : {}),
      ...(item.labels ? { labels: item.labels } : {}),
      ...(item.label ? { label: item.label } : {}),
      category: item.category ?? builtin?.category ?? 'creative',
      swatch: item.swatch ?? palette?.swatch ?? builtin?.swatch ?? '#8A8A8A',
      preview: item.preview ?? palette?.preview ?? builtin?.preview ?? ['#5B6B7A', '#2A3540'],
      spec,
      builtin: Boolean(builtin),
      ...(item.isNew ? { isNew: true } : {}),
    };
    map.set(item.id, preset);
  }

  const result: CallEffectPreset[] = [];
  const none = map.get('none');
  if (none) result.push(none);
  for (const builtin of BUILTIN_CALL_EFFECTS) {
    if (builtin.id === 'none') continue;
    const current = map.get(builtin.id);
    if (current) result.push(current);
  }
  for (const id of remoteOrder) {
    if (BUILTIN_BY_ID.has(id)) continue;
    const current = map.get(id);
    if (current) result.push(current);
  }
  return result;
}

export function resolveCallEffectLabel(
  preset: CallEffectPreset,
  language: string,
  translate: (key: TranslationKey) => string
): string {
  const tagged = preset.labels?.[language];
  if (tagged) return tagged;
  if (preset.labelKey) return translate(preset.labelKey);
  return preset.labels?.en ?? preset.labels?.tr ?? preset.label ?? preset.id;
}

export function serializeNativeEffectSpecs(presets: readonly CallEffectPreset[]): string {
  return JSON.stringify(
    presets
      .filter((preset) => preset.id !== 'none')
      .map((preset) => ({
        id: preset.id,
        yScale: preset.spec.yScale,
        yOffset: preset.spec.yOffset,
        uScale: preset.spec.uScale,
        uOffset: preset.spec.uOffset,
        vScale: preset.spec.vScale,
        vOffset: preset.spec.vOffset,
        gamma: preset.spec.gamma,
        solarize: preset.spec.solarize,
        posterize: preset.spec.posterize,
      }))
  );
}
