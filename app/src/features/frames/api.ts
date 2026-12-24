import type { TranslationKey } from '@/i18n';
import { resolveFrameDesign } from './frameAssets';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  AvatarFrameInfo,
  AvatarFrameStore,
  AvatarLevel,
  EquippedFrameRef,
  FrameRarity,
  FrameSource,
  LocalizedText,
  ProfileLevelInfo,
  ProfileLevelRef,
  PurchaseResult,
} from './types';

interface RawFrame {
  id: string;
  code: string;
  name: LocalizedText | null;
  description: LocalizedText | null;
  design: string;
  image_url: string | null;
  rarity: FrameRarity;
  collection: string | null;
  vip_only: boolean;
  price_coins: number | null;
  level_code: string | null;
  sort_order: number;
  owned: boolean;
  source: FrameSource | null;
  granted_at: string | null;
}

interface RawLevel {
  code: string;
  name: LocalizedText | null;
  sort_order: number;
  min_total_coins: number;
}

interface RawStore {
  frames: RawFrame[];
  levels: RawLevel[];
  equipped_frame_id: string | null;
  total_purchased_coins: number;
}

const FRAME_ERROR_KEYS: Record<string, TranslationKey> = {
  insufficient_coin_balance: 'frames.error.insufficient',
  already_owned: 'frames.error.alreadyOwned',
  frame_not_owned: 'frames.error.notOwned',
  level_reward_only: 'frames.error.levelOnly',
  frame_unavailable: 'frames.error.unavailable',
  frame_not_for_sale: 'frames.error.notForSale',
  frame_not_claimable: 'frames.error.notClaimable',
  vip_required: 'vip.error.required',
  not_authenticated: 'errors.sessionRequired',
};

function mapFrameError(error: unknown): DataError {
  const message = (
    error instanceof Error ? error.message : ((error as { message?: string } | null)?.message ?? '')
  ).toLowerCase();
  for (const [code, key] of Object.entries(FRAME_ERROR_KEYS)) {
    if (message.includes(code)) return new DataError(key, code, error);
  }
  return toDataError(error, 'frames.error.generic');
}

function mapFrame(row: RawFrame): AvatarFrameInfo {
  return {
    id: row.id,
    code: row.code,
    name: row.name ?? {},
    description: row.description ?? {},
    design: resolveFrameDesign(row.design, row.code) ?? row.design,
    imageUrl: row.image_url,
    rarity: row.rarity,
    collection: row.collection,
    vipOnly: Boolean(row.vip_only),
    priceCoins: row.price_coins,
    levelCode: row.level_code,
    sortOrder: row.sort_order,
    owned: row.owned,
    source: row.source,
    grantedAt: row.granted_at,
  };
}

function mapLevel(row: RawLevel): AvatarLevel {
  return {
    code: row.code,
    name: row.name ?? {},
    sortOrder: row.sort_order,
    minTotalCoins: Number(row.min_total_coins),
  };
}

/**
 * Mağaza yanıtı kullanıcıya özeldir (sahip olunan çerçeveler, kiralanan seviye).
 * Kısa süreli önbelleğe kullanıcı kimliğiyle birlikte yazılır; satın alma,
 * sahiplenme veya takma işlemleri önbelleği geçersiz kılar.
 */
const FRAME_STORE_TTL_MS = 60_000;
let frameStoreCache: { userId: string; value: AvatarFrameStore; loadedAt: number } | null = null;
let frameStoreInflight: { userId: string; promise: Promise<AvatarFrameStore> } | null = null;
let frameStoreRevision = 0;

/**
 * Önbellek geçersiz kılınınca artar; ekranlar kendi kısa süreli vitrin
 * önbelleklerinin bayatlayıp bayatlamadığını bu sürümle anlar.
 */
export function getFrameStoreRevision(): number {
  return frameStoreRevision;
}

/**
 * Taze mağaza verisi her çekildiğinde canlı çerçeve katmanına haber verilir;
 * seviye kartı, çerçeve vitrini ve yeni çerçeve uyarıları tek kaynaktan beslenir.
 */
type FrameStoreObserver = (userId: string, store: AvatarFrameStore) => void;
let frameStoreObserver: FrameStoreObserver | null = null;

export function setFrameStoreObserver(observer: FrameStoreObserver | null): void {
  frameStoreObserver = observer;
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

async function requestAvatarFrameStore(): Promise<AvatarFrameStore> {
  const { data, error } = await supabase.rpc('get_avatar_frame_store');
  if (error) throw mapFrameError(error);
  const raw = data as RawStore | null;
  if (!raw) throw new DataError('frames.error.generic');
  return {
    frames: (raw.frames ?? []).map(mapFrame),
    levels: (raw.levels ?? []).map(mapLevel),
    equippedFrameId: raw.equipped_frame_id,
    totalPurchasedCoins: Number(raw.total_purchased_coins ?? 0),
  };
}

export async function fetchAvatarFrameStore(options?: { force?: boolean }): Promise<AvatarFrameStore> {
  const userId = await currentUserId();
  if (!options?.force && userId) {
    const cached = frameStoreCache;
    if (cached && cached.userId === userId && Date.now() - cached.loadedAt < FRAME_STORE_TTL_MS) {
      frameStoreObserver?.(userId, cached.value);
      return cached.value;
    }
    const inflight = frameStoreInflight;
    if (inflight && inflight.userId === userId) return inflight.promise;
  }
  const promise = requestAvatarFrameStore()
    .then((value) => {
      if (userId) {
        frameStoreCache = { userId, value, loadedAt: Date.now() };
        frameStoreObserver?.(userId, value);
      }
      return value;
    })
    .finally(() => {
      if (frameStoreInflight?.promise === promise) frameStoreInflight = null;
    });
  if (userId) frameStoreInflight = { userId, promise };
  return promise;
}

export function invalidateFrameStore(): void {
  frameStoreRevision += 1;
  frameStoreCache = null;
  frameStoreInflight = null;
}

interface RawLevelRef {
  code: string;
  name: LocalizedText | null;
  min_total_coins: number;
  sort_order: number;
}

interface RawProfileLevel {
  level: RawLevelRef | null;
  next_level: RawLevelRef | null;
  is_max_level: boolean;
  total_purchased_coins?: number | string | null;
}

function mapLevelRef(row: RawLevelRef): ProfileLevelRef {
  return {
    code: row.code,
    name: row.name ?? {},
    minTotalCoins: Number(row.min_total_coins),
    sortOrder: row.sort_order,
  };
}

export async function fetchProfileLevel(userId: string): Promise<ProfileLevelInfo> {
  const { data, error } = await supabase.rpc('get_profile_level', { p_user_id: userId });
  if (error) throw mapFrameError(error);
  const raw = data as RawProfileLevel | null;
  return {
    level: raw?.level ? mapLevelRef(raw.level) : null,
    nextLevel: raw?.next_level ? mapLevelRef(raw.next_level) : null,
    isMaxLevel: Boolean(raw?.is_max_level),
    totalPurchasedCoins: Number(raw?.total_purchased_coins ?? 0) || 0,
  };
}

export async function equipAvatarFrame(frameId: string): Promise<void> {
  const { error } = await supabase.rpc('equip_avatar_frame', { p_frame_id: frameId });
  if (error) throw mapFrameError(error);
  invalidateFrameStore();
}

export async function unequipAvatarFrame(): Promise<void> {
  const { error } = await supabase.rpc('unequip_avatar_frame');
  if (error) throw mapFrameError(error);
  invalidateFrameStore();
}

export async function claimFreeAvatarFrame(frameId: string): Promise<void> {
  const { error } = await supabase.rpc('claim_free_avatar_frame', { p_frame_id: frameId });
  if (error) throw mapFrameError(error);
  invalidateFrameStore();
}

export async function purchaseAvatarFrame(frameId: string): Promise<PurchaseResult> {
  const { data, error } = await supabase.rpc('purchase_avatar_frame', { p_frame_id: frameId });
  if (error) throw mapFrameError(error);
  invalidateFrameStore();
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    frameId: String(raw.frame_id ?? frameId),
    pricePaid: Number(raw.price_paid ?? 0),
    purchasedBalance: Number(raw.purchased_balance ?? 0),
    bonusBalance: Number(raw.bonus_balance ?? 0),
    totalBalance: Number(raw.total_balance ?? 0),
  };
}

interface RawEquipped {
  user_id: string;
  frame: { id: string; code: string; design: string; image_url: string | null } | null;
}

export async function fetchEquippedFrames(userIds: string[]): Promise<Map<string, EquippedFrameRef | null>> {
  const result = new Map<string, EquippedFrameRef | null>();
  if (userIds.length === 0) return result;
  const { data, error } = await supabase.rpc('get_equipped_frames', { p_user_ids: userIds });
  if (error) throw toDataError(error, 'errors.loadFailed');
  for (const row of (data ?? []) as RawEquipped[]) {
    result.set(
      row.user_id,
      row.frame
        ? {
            id: row.frame.id,
            design: resolveFrameDesign(row.frame.design, row.frame.code) ?? row.frame.design,
            imageUrl: row.frame.image_url,
          }
        : null
    );
  }
  return result;
}

/**
 * Seviye merdiveni herkese açık bir katalogdur (avatar_levels). Ziyaret edilen
 * profilin seviye ayrıntısında "hangi basakta" olduğunu gösterebilmek için
 * çerçeve mağazası yüklenmeden de okunabilir; uzun süre önbellekte kalır.
 */
const LEVEL_LADDER_TTL_MS = 10 * 60_000;
let levelLadderCache: { value: AvatarLevel[]; loadedAt: number } | null = null;
let levelLadderInflight: Promise<AvatarLevel[]> | null = null;

export async function fetchLevelLadder(): Promise<AvatarLevel[]> {
  const cached = levelLadderCache;
  if (cached && Date.now() - cached.loadedAt < LEVEL_LADDER_TTL_MS) return cached.value;
  if (levelLadderInflight) return levelLadderInflight;
  const promise = (async () => {
    const { data, error } = await supabase
      .from('avatar_levels')
      .select('code, name, sort_order, min_total_coins')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) throw mapFrameError(error);
    const rows = (data ?? []) as RawLevel[];
    if (rows.length === 0) throw new DataError('frames.error.generic', 'empty_level_ladder');
    const value = rows.map(mapLevel);
    levelLadderCache = { value, loadedAt: Date.now() };
    return value;
  })().finally(() => {
    if (levelLadderInflight === promise) levelLadderInflight = null;
  });
  levelLadderInflight = promise;
  return promise;
}
