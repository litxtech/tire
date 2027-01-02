import { supabase } from '@/services/supabase';
import type { BroadcasterLevelInfo, BroadcasterLevelRef } from './types';

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return 0;
}

function parseName(raw: unknown): Record<string, string> {
  const name: Record<string, string> = {};
  if (raw && typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value === 'string') name[key] = value;
    }
  }
  return name;
}

function parseLevelRef(raw: unknown): BroadcasterLevelRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const code = typeof row.code === 'string' ? row.code : '';
  if (!code) return null;
  return {
    code,
    name: parseName(row.name),
    minCallMinutes: Math.max(0, Math.floor(asNumber(row.min_call_minutes))),
    minActiveDays: Math.max(0, Math.floor(asNumber(row.min_active_days))),
    sortOrder: Math.floor(asNumber(row.sort_order)),
  };
}

export function emptyBroadcasterLevelInfo(): BroadcasterLevelInfo {
  return {
    isBroadcaster: false,
    totalMinutes: 0,
    activeDays: 0,
    level: null,
    nextLevel: null,
    isMaxLevel: false,
  };
}

function parseInfo(raw: Record<string, unknown>): BroadcasterLevelInfo {
  return {
    isBroadcaster: raw.is_broadcaster === true,
    totalMinutes: Math.max(0, Math.floor(asNumber(raw.total_minutes))),
    activeDays: Math.max(0, Math.floor(asNumber(raw.active_days))),
    level: parseLevelRef(raw.level),
    nextLevel: parseLevelRef(raw.next_level),
    isMaxLevel: raw.is_max_level === true,
  };
}

/** Toplu yayıncı seviyesi çağrısı: kimlik -> seviye bilgisi eşlemesi döner. */
export async function fetchBroadcasterLevels(
  userIds: string[]
): Promise<Map<string, BroadcasterLevelInfo>> {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  const result = new Map<string, BroadcasterLevelInfo>();
  if (ids.length === 0) return result;
  const { data, error } = await supabase.rpc('get_broadcaster_levels', { p_user_ids: ids });
  if (error) throw error;
  if (!Array.isArray(data)) return result;
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const userId = typeof row.user_id === 'string' ? row.user_id : '';
    if (!userId) continue;
    result.set(userId, parseInfo(row));
  }
  return result;
}
