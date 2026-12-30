import { supabase } from '@/services/supabase';
import { toDataError } from '@/services/dataErrors';

/** Yöneticinin karakterin cebine bıraktığı notun türü. */
export type CharacterNoticeKind = 'news' | 'announcement' | 'request';

/** Karakterin cebinden çıkarıp kullanıcıya gösterdiği açık bildirim. */
export interface CharacterNotice {
  id: string;
  kind: CharacterNoticeKind;
  title: string;
  body: string | null;
  /** Dokununca gidilecek uygulama içi sayfa (ör. /notifications). */
  targetRoute: string;
  createdAt: string;
  expiresAt: string | null;
}

/** Uygulama içi mutlak yol: '/' ile başlar, köşeli parantez/boşluk yok, en çok 200 karakter. */
function isSafeAppRoute(route: string | null | undefined): route is string {
  if (!route || !route.startsWith('/') || route.includes('[') || route.includes(' ')) return false;
  return route.length <= 200;
}

const NOTICE_KINDS = new Set<string>(['news', 'announcement', 'request']);

/**
 * Oturumdaki kullanıcının açık karakter bildirimleri (en fazla 3, en eskisi
 * önce). Sunucu yalnız açık (okunmamış, iptal edilmemiş, süresi dolmamış)
 * kayıtları döndürür; bozuk ya da güvenli olmayan rota içeren satırlar atlanır.
 */
export async function fetchMyCharacterNotices(): Promise<CharacterNotice[]> {
  const { data, error } = await supabase.rpc('get_my_character_notices');
  if (error) throw toDataError(error, 'errors.loadFailed');
  const raw = (data ?? {}) as { items?: unknown };
  const list = Array.isArray(raw.items) ? raw.items : [];
  const result: CharacterNotice[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== 'string' || !row.id) continue;
    if (typeof row.kind !== 'string' || !NOTICE_KINDS.has(row.kind)) continue;
    const title = typeof row.title === 'string' ? row.title.replace(/\s+/g, ' ').trim() : '';
    if (!title) continue;
    const route = typeof row.target_route === 'string' ? row.target_route.trim() : null;
    if (!isSafeAppRoute(route)) continue;
    const body = typeof row.body === 'string' && row.body.trim() ? row.body.trim() : null;
    result.push({
      id: row.id,
      kind: row.kind as CharacterNoticeKind,
      title,
      body,
      targetRoute: route,
      createdAt: typeof row.created_at === 'string' ? row.created_at : '',
      expiresAt: typeof row.expires_at === 'string' ? row.expires_at : null,
    });
  }
  return result;
}

/**
 * Bildirimi kapatır: bir daha gösterilmez. Yalnız kullanıcının kendi bildirimi
 * kapanır; zaten kapalıysa sunucu zararsızca false döner.
 */
export async function dismissCharacterNotice(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('dismiss_character_notice', { p_id: id });
  if (error) throw toDataError(error, 'errors.saveFailed');
  const raw = (data ?? {}) as { dismissed?: boolean };
  return raw.dismissed === true;
}
