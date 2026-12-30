import { supabase } from '@/services/supabase';
import {
  NEGATIVE_TAGS,
  POSITIVE_TAGS,
  type RatingSubmitResult,
  type ReputationTag,
  type ReputationVerdict,
  type RespectValue,
  type UserReputation,
  type UserReputationRespect,
  type UserReputationReply,
  type UserReputationTagCount,
  type UserReputationViewer,
} from './types';

const CACHE_TTL_MS = 60_000;
const CACHE_LIMIT = 80;

interface CacheEntry {
  value: UserReputation;
  at: number;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<UserReputation | null>>();
/** RPC henüz dağıtılmadıysa oturum boyunca tekrar denenmez. */
let rpcUnavailable = false;

function isMissingRpcError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null | undefined;
  const code = e?.code ?? '';
  const message = (e?.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('could not find the function') ||
    (message.includes('function') && message.includes('does not exist'))
  );
}

const ALL_TAGS: readonly string[] = [...POSITIVE_TAGS, ...NEGATIVE_TAGS];

function toCount(value: unknown): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

function toPct(value: unknown): number | null {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function toRespect(value: unknown): RespectValue | null {
  if (value === 1 || value === '1') return 1;
  if (value === -1 || value === '-1') return -1;
  if (value === 0 || value === '0') return 0;
  return null;
}

function toVerdict(value: unknown): ReputationVerdict | null {
  return value === 'respectful' || value === 'mixed' || value === 'disrespectful' ? value : null;
}

function toTags(value: unknown): ReputationTag[] {
  if (!Array.isArray(value)) return [];
  const tags: ReputationTag[] = [];
  for (const item of value) {
    if (typeof item === 'string' && ALL_TAGS.includes(item) && !tags.includes(item as ReputationTag)) {
      tags.push(item as ReputationTag);
    }
  }
  return tags;
}

function toTagCounts(value: unknown): UserReputationTagCount[] {
  if (!Array.isArray(value)) return [];
  const rows: UserReputationTagCount[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { tag?: unknown; count?: unknown };
    if (typeof row.tag !== 'string' || !ALL_TAGS.includes(row.tag)) continue;
    const count = toCount(row.count);
    if (count <= 0) continue;
    rows.push({ tag: row.tag as ReputationTag, count });
  }
  return rows;
}

function mapReply(raw: unknown): UserReputationReply {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    rate: toPct(row.rate),
    sample: toCount(row.sample),
    answered: toCount(row.answered),
    callRate: toPct(row.call_rate),
    callSample: toCount(row.call_sample),
    messageRate: toPct(row.message_rate),
    messageSample: toCount(row.message_sample),
  };
}

function mapRespect(raw: unknown): UserReputationRespect {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    pct: toPct(row.pct),
    verdict: toVerdict(row.verdict),
    total: toCount(row.total),
    respectful: toCount(row.respectful),
    neutral: toCount(row.neutral),
    disrespectful: toCount(row.disrespectful),
    tags: toTagCounts(row.tags),
  };
}

function mapViewer(raw: unknown): UserReputationViewer {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    canRate: row.can_rate === true,
    respect: toRespect(row.respect),
    tags: toTags(row.tags),
  };
}

function mapReputation(raw: unknown, userId: string): UserReputation | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  return {
    userId: typeof row.user_id === 'string' && row.user_id ? row.user_id : userId,
    minSample: toCount(row.min_sample) || 3,
    reply: mapReply(row.reply),
    respect: mapRespect(row.respect),
    viewer: mapViewer(row.viewer),
    computedAt: typeof row.computed_at === 'string' ? row.computed_at : '',
  };
}

function remember(userId: string, value: UserReputation): void {
  cache.delete(userId);
  cache.set(userId, { value, at: Date.now() });
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

/**
 * Tanıtım kartı için kullanıcı itibarını getirir. Hata veya RPC yokluğunda
 * kartın geri kalanını bozmamak için null döner; kısa süreli bellek önbelleği
 * aynı kartı tekrar açarken ek istek atılmasını engeller.
 */
export async function fetchUserReputation(
  userId: string,
  options?: { force?: boolean }
): Promise<UserReputation | null> {
  if (!userId || rpcUnavailable) return null;
  const force = options?.force === true;
  const cached = cache.get(userId);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.value;
  }
  const pending = inflight.get(userId);
  if (pending) return pending;

  const request = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_user_reputation', { p_user_id: userId });
      if (error) {
        if (isMissingRpcError(error)) rpcUnavailable = true;
        return null;
      }
      const mapped = mapReputation(data, userId);
      if (mapped) remember(userId, mapped);
      return mapped;
    } catch {
      return null;
    } finally {
      inflight.delete(userId);
    }
  })();
  inflight.set(userId, request);
  return request;
}

/**
 * Saygı değerlendirmesini kaydeder/günceller. Yetki kontrolü tamamen sunucuda:
 * son 30 günde bitmiş görüşme ya da iki taraflı birebir sohbet yoksa
 * 'not_eligible' döner.
 */
export async function submitUserRating(
  rateeId: string,
  respect: RespectValue,
  tags: readonly ReputationTag[]
): Promise<RatingSubmitResult> {
  try {
    const { data, error } = await supabase.rpc('submit_user_rating', {
      p_ratee_id: rateeId,
      p_respect: respect,
      p_tags: [...tags],
    });
    if (error) {
      const message = (error.message ?? '').toLowerCase();
      if (message.includes('rating_not_eligible')) return { ok: false, error: 'not_eligible' };
      if (message.includes('rating_invalid')) return { ok: false, error: 'invalid' };
      return { ok: false, error: 'failed' };
    }
    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (row.ok !== true) return { ok: false, error: 'failed' };
    // Kartın bir sonraki açılışı güncel sayıları görsün.
    cache.delete(rateeId);
    return {
      ok: true,
      respect: toRespect(row.respect) ?? respect,
      tags: toTags(row.tags),
    };
  } catch {
    return { ok: false, error: 'failed' };
  }
}
