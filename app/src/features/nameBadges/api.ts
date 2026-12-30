import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { NameBadgeDef, NameBadgeKind, NameBadgeSide } from './types';

interface RawBadge {
  id: string;
  code: string;
  kind: string;
  label: Record<string, string> | null;
  description: Record<string, string> | null;
  design: string;
  icon: string | null;
  color: string;
  color_secondary: string | null;
  text_color: string | null;
  placement_profile: string;
  placement_feed: string;
  placement_list: string;
  placement_message: string;
  tick_order: string;
  sort_order: number;
}

interface RawVisibility {
  profile?: boolean;
  feed?: boolean;
  message?: boolean;
  list?: boolean;
}

interface RawRow {
  user_id: string;
  badge: RawBadge | null;
  visibility?: RawVisibility | null;
}

function side(value: unknown, fallback: NameBadgeSide): NameBadgeSide {
  return value === 'before' || value === 'after' ? value : fallback;
}

function hex(value: unknown, fallback: string | null): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function visible(value: unknown): boolean {
  return value !== false;
}

function mapBadge(raw: RawBadge, visibility: RawVisibility | null | undefined): NameBadgeDef {
  const kind: NameBadgeKind = raw.kind === 'title' ? 'title' : 'tick';
  return {
    id: String(raw.id),
    code: raw.code,
    kind,
    label: raw.label && typeof raw.label === 'object' ? raw.label : {},
    description:
      raw.description && typeof raw.description === 'object' ? raw.description : {},
    design: raw.design || 'plain',
    icon: raw.icon ?? null,
    color: hex(raw.color, '#7C3AED') as string,
    colorSecondary: hex(raw.color_secondary, null),
    textColor: hex(raw.text_color, null),
    placement: {
      profile: side(raw.placement_profile, 'after'),
      feed: side(raw.placement_feed, 'after'),
      message: side(raw.placement_message, 'after'),
      list: side(raw.placement_list, 'after'),
    },
    visibility: {
      profile: visible(visibility?.profile),
      feed: visible(visibility?.feed),
      message: visible(visibility?.message),
      list: visible(visibility?.list),
    },
    tickOrder: side(raw.tick_order, 'after'),
    sortOrder: typeof raw.sort_order === 'number' ? raw.sort_order : 100,
  };
}

/**
 * Verilen kullanıcıların yayındaki ad rozetlerini tek çağrıda getirir.
 * Sunucu yalnız aktif rozetleri ve ataması duran kayıtları döndürür.
 */
export async function fetchNameBadges(
  userIds: string[]
): Promise<Map<string, NameBadgeDef[]>> {
  const ids = [...new Set(userIds.filter(Boolean))].slice(0, 200);
  const result = new Map<string, NameBadgeDef[]>();
  if (ids.length === 0) return result;

  const { data, error } = await supabase.rpc('get_name_badges', { p_user_ids: ids });
  if (error) throw toDataError(error, 'errors.loadFailed');

  for (const row of (data ?? []) as RawRow[]) {
    if (!row?.user_id || !row.badge) continue;
    const list = result.get(row.user_id) ?? [];
    list.push(mapBadge(row.badge, row.visibility));
    result.set(row.user_id, list);
  }
  return result;
}
