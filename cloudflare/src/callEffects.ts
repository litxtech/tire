// ---------------------------------------------------------------------------
// SIGO Canli Gorusme Efektleri Katalogu
//
// Uclar:
//   GET  /call-effects/catalog          (herkese acik; oturum gerekmez)
//   GET  /admin/call-effects/catalog    (settings.manage izni)
//   PUT  /admin/call-effects/catalog    (tam listeyi degistirir)
//   POST /admin/call-effects/catalog    (tek efekt ekler/gunceller veya kaldirir)
//
// Katalog veritabani yerine ozel R2'de
// `private/_system/call-effects/catalog.json` olarak tutulur; boylece canli
// SQL migration gerekmez. Istemciler yeni surumu gorunce efektleri native
// isleyicilere senkronize eder; gorusme odalari ve galeri uygulama
// guncellemesi olmadan guncellenir.
// ---------------------------------------------------------------------------

interface CallEffectsEnv {
  BUCKET: R2Bucket;
  ARCHIVE?: R2Bucket;
}

const CATALOG_OBJECT = "private/_system/call-effects/catalog.json";
const ID_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;
const CATEGORIES = ["warm", "cool", "vivid", "mono", "retro", "creative"] as const;
const MAX_EFFECTS = 200;
const MAX_LABELS = 30;

type CallEffectCategory = (typeof CATEGORIES)[number];

interface CallEffectSpec {
  yScale: number;
  yOffset: number;
  uScale: number;
  uOffset: number;
  vScale: number;
  vOffset: number;
  gamma: number;
  solarize: number;
  posterize: number;
}

interface StoredCallEffect {
  id: string;
  hidden?: true;
  category?: CallEffectCategory;
  label?: string;
  labels?: Record<string, string>;
  spec?: CallEffectSpec;
  swatch?: string;
  preview?: [string, string];
  isNew?: true;
}

interface StoredCallEffectsCatalog {
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
  effects: StoredCallEffect[];
}

export interface PublicCallEffectsCatalog {
  version: number;
  updatedAt: string | null;
  effects: StoredCallEffect[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeSpec(raw: unknown): CallEffectSpec | null {
  if (!isRecord(raw)) return null;
  const coreKeys = ["yScale", "yOffset", "uScale", "uOffset", "vScale", "vOffset"];
  if (!coreKeys.some((key) => typeof raw[key] === "number" && Number.isFinite(raw[key]))) {
    return null;
  }
  let solarize = Math.round(clamp(numberOr(raw.solarize, 0), 0, 255));
  if (solarize < 1) solarize = 0;
  let posterize = Math.round(clamp(numberOr(raw.posterize, 0), 0, 16));
  if (posterize < 2) posterize = 0;
  return {
    yScale: clamp(numberOr(raw.yScale, 1), -2.5, 3),
    yOffset: clamp(numberOr(raw.yOffset, 0), -255, 255),
    uScale: clamp(numberOr(raw.uScale, 1), -2.5, 3),
    uOffset: clamp(numberOr(raw.uOffset, 0), -255, 255),
    vScale: clamp(numberOr(raw.vScale, 1), -2.5, 3),
    vOffset: clamp(numberOr(raw.vOffset, 0), -255, 255),
    gamma: clamp(numberOr(raw.gamma, 1), 0.3, 3),
    solarize,
    posterize,
  };
}

function normalizeLabels(raw: unknown, singleLabel?: unknown): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  if (isRecord(raw)) {
    let count = 0;
    for (const [code, value] of Object.entries(raw)) {
      if (count >= MAX_LABELS) break;
      if (!LANGUAGE_CODE_PATTERN.test(code) || typeof value !== "string") continue;
      const trimmed = value.trim().slice(0, 80);
      if (!trimmed) continue;
      out[code] = trimmed;
      count += 1;
    }
  }
  if (Object.keys(out).length === 0 && typeof singleLabel === "string" && singleLabel.trim()) {
    out.en = singleLabel.trim().slice(0, 80);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeEffect(raw: unknown): StoredCallEffect | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!ID_PATTERN.test(id) || id === "none") return null;
  if (raw.hidden === true || raw.enabled === false) {
    return { id, hidden: true };
  }
  const spec = normalizeSpec(raw.spec);
  if (!spec) return null;
  const labels = normalizeLabels(raw.labels, raw.label);
  const label =
    typeof raw.label === "string" && raw.label.trim()
      ? raw.label.trim().slice(0, 80)
      : undefined;
  const category =
    typeof raw.category === "string" && (CATEGORIES as readonly string[]).includes(raw.category)
      ? (raw.category as CallEffectCategory)
      : undefined;
  const swatch =
    typeof raw.swatch === "string" && HEX_COLOR_PATTERN.test(raw.swatch.trim())
      ? raw.swatch.trim()
      : undefined;
  let preview: [string, string] | undefined;
  if (
    Array.isArray(raw.preview) &&
    raw.preview.length === 2 &&
    typeof raw.preview[0] === "string" &&
    typeof raw.preview[1] === "string" &&
    HEX_COLOR_PATTERN.test(raw.preview[0].trim()) &&
    HEX_COLOR_PATTERN.test(raw.preview[1].trim())
  ) {
    preview = [raw.preview[0].trim(), raw.preview[1].trim()];
  }
  return {
    id,
    ...(category ? { category } : {}),
    ...(label ? { label } : {}),
    ...(labels ? { labels } : {}),
    spec,
    ...(swatch ? { swatch } : {}),
    ...(preview ? { preview } : {}),
    ...(raw.isNew === true ? { isNew: true } : {}),
  };
}

function catalogBucket(env: CallEffectsEnv): R2Bucket {
  return env.ARCHIVE ?? env.BUCKET;
}

async function readStoredCatalog(env: CallEffectsEnv): Promise<StoredCallEffectsCatalog> {
  const empty: StoredCallEffectsCatalog = {
    version: 0,
    updatedAt: null,
    updatedBy: null,
    effects: [],
  };
  try {
    const object = await catalogBucket(env).get(CATALOG_OBJECT);
    if (!object) return empty;
    const raw = (await object.json().catch(() => null)) as unknown;
    if (!isRecord(raw)) return empty;
    const effects: StoredCallEffect[] = [];
    if (Array.isArray(raw.effects)) {
      for (const item of raw.effects.slice(0, MAX_EFFECTS)) {
        const normalized = normalizeEffect(item);
        if (normalized) effects.push(normalized);
      }
    }
    return {
      version:
        typeof raw.version === "number" && Number.isFinite(raw.version)
          ? Math.max(0, Math.floor(raw.version))
          : 0,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
      updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : null,
      effects,
    };
  } catch {
    return empty;
  }
}

async function writeStoredCatalog(
  env: CallEffectsEnv,
  stored: StoredCallEffectsCatalog
): Promise<boolean> {
  try {
    await catalogBucket(env).put(CATALOG_OBJECT, JSON.stringify(stored), {
      httpMetadata: { contentType: "application/json" },
    });
    return true;
  } catch {
    return false;
  }
}

export async function handlePublicCallEffectsCatalog(
  env: CallEffectsEnv
): Promise<PublicCallEffectsCatalog> {
  const stored = await readStoredCatalog(env);
  return {
    version: stored.version,
    updatedAt: stored.updatedAt,
    effects: stored.effects,
  };
}

export interface AdminCatalogResult {
  status: number;
  body: unknown;
}

export async function handleAdminCallEffectsCatalog(
  req: Request,
  env: CallEffectsEnv,
  adminUserId: string
): Promise<AdminCatalogResult> {
  if (req.method === "GET") {
    const stored = await readStoredCatalog(env);
    return { status: 200, body: stored };
  }

  const payload = (await req.json().catch(() => null)) as unknown;
  if (!isRecord(payload)) return { status: 400, body: { error: "invalid_body" } };
  const stored = await readStoredCatalog(env);
  let nextEffects: StoredCallEffect[];

  if (req.method === "PUT") {
    if (!Array.isArray(payload.effects)) {
      return { status: 400, body: { error: "invalid_effects" } };
    }
    if (payload.effects.length > MAX_EFFECTS) {
      return { status: 400, body: { error: "too_many_effects" } };
    }
    const seen = new Set<string>();
    nextEffects = [];
    for (const raw of payload.effects) {
      const effect = normalizeEffect(raw);
      if (!effect) return { status: 400, body: { error: "invalid_effect" } };
      if (seen.has(effect.id)) return { status: 400, body: { error: "duplicate_effect_id" } };
      seen.add(effect.id);
      nextEffects.push(effect);
    }
  } else if (req.method === "POST") {
    if (typeof payload.removeId === "string") {
      const removeId = payload.removeId.trim();
      if (!ID_PATTERN.test(removeId)) {
        return { status: 400, body: { error: "invalid_effect_id" } };
      }
      nextEffects = stored.effects.filter((effect) => effect.id !== removeId);
    } else if (isRecord(payload.effect)) {
      const effect = normalizeEffect(payload.effect);
      if (!effect) return { status: 400, body: { error: "invalid_effect" } };
      const index = stored.effects.findIndex((item) => item.id === effect.id);
      if (index >= 0) {
        nextEffects = stored.effects.map((item, i) => (i === index ? effect : item));
      } else {
        if (stored.effects.length >= MAX_EFFECTS) {
          return { status: 400, body: { error: "too_many_effects" } };
        }
        nextEffects = [...stored.effects, effect];
      }
    } else {
      return { status: 400, body: { error: "invalid_body" } };
    }
  } else {
    return { status: 405, body: { error: "method_not_allowed" } };
  }

  const next: StoredCallEffectsCatalog = {
    version: stored.version + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: adminUserId,
    effects: nextEffects,
  };
  const saved = await writeStoredCatalog(env, next);
  if (!saved) return { status: 500, body: { error: "catalog_save_failed" } };
  return { status: 200, body: next };
}
