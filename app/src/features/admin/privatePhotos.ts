import { Platform } from 'react-native';
import { env } from '@/config/env';
import { supabase } from '@/services/supabase';
import { DataError } from '@/services/dataErrors';
import { adminRpc, type Paged } from './api';

/**
 * Yöneticinin Özel Koleksiyon ilanlarını denetlemesi.
 *
 * Liste ve detay RPC'leri ilan satırına yazmaz; orijinal içerik yalnızca medya
 * Worker'ının /admin/private-photo/<id> ucu üzerinden ve yöneticinin kendi
 * oturum jetonuyla akıtılır. Her detay açılışı sunucuda admin_audit_log'a
 * 'private_photo_reviewed' olarak işlenir. Yazma işlemleri: akış görünürlüğü
 * (feed.moderate) ve ilanı silme/kullanıcı erişimine kapatma
 * (private_photos.delete). Satıcıya bildirim gitmez.
 */

export interface AdminPrivatePhotoRow {
  id: string;
  seller_id: string;
  seller_username: string | null;
  seller_avatar_url: string | null;
  seller_verified: boolean;
  buyer_id: string | null;
  buyer_username: string | null;
  caption: string | null;
  price_coins: number;
  status: string;
  preview_url: string | null;
  has_original: boolean;
  report_count: number;
  created_at: string;
  sold_at: string | null;
  removed_at: string | null;
  removal_reason: string | null;
  /** Yönetici listesinde bayrak: ilan diğer kullanıcıların akışında yayında değil. */
  feed_hidden: boolean;
  feed_hidden_at: string | null;
  feed_hidden_reason: string | null;
  open_reports: number;
  screenshot_attempts: number;
}

export interface AdminPrivatePhotoReport {
  id: string;
  status: string;
  reason: string | null;
  details: string | null;
  priority: string | null;
  reporter_username: string | null;
  created_at: string;
  resolution: string | null;
  resolved_at: string | null;
}

export interface AdminPrivatePhotoAttempt {
  id: string;
  username: string | null;
  target_username: string | null;
  surface: string;
  platform: string;
  protection_state: string;
  created_at: string;
}

export interface AdminPrivatePhotoDetail {
  id: string;
  seller_id: string;
  seller: {
    id: string;
    username: string | null;
    avatar_url: string | null;
    verified: boolean;
    country_code: string | null;
    account_status: string | null;
  };
  buyer_id: string | null;
  buyer_username: string | null;
  caption: string | null;
  price_coins: number;
  status: string;
  preview_url: string | null;
  has_original: boolean;
  content_type: string;
  report_count: number;
  created_at: string;
  updated_at: string;
  sold_at: string | null;
  removed_at: string | null;
  removal_reason: string | null;
  feed_hidden: boolean;
  feed_hidden_at: string | null;
  feed_hidden_reason: string | null;
  purchase: {
    id: string;
    buyer_id: string;
    price_coins: number;
    seller_coins: number;
    commission_coins: number;
    bonus_coins_spent: number;
    purchased_coins_spent: number;
    created_at: string;
  } | null;
  reports: AdminPrivatePhotoReport[];
  screenshot_attempts: AdminPrivatePhotoAttempt[];
}

export const PRIVATE_PHOTO_STATUS_FILTERS = [
  { value: '', label: 'Tümü' },
  { value: 'active', label: 'Yayında' },
  { value: 'sold', label: 'Satıldı' },
  { value: 'withdrawn', label: 'Çekildi' },
  { value: 'removed', label: 'Kaldırıldı' },
];

const PRIVATE_PHOTO_STATUS_LABELS: Record<string, string> = {
  active: 'Yayında',
  sold: 'Satıldı',
  withdrawn: 'Çekildi',
  removed: 'Kaldırıldı',
};

export function privatePhotoStatus(status: string | null | undefined): string {
  if (!status) return '—';
  return PRIVATE_PHOTO_STATUS_LABELS[status] ?? status;
}

export function adminListPrivatePhotos(args: {
  status?: string | null;
  query?: string | null;
  limit?: number;
  offset?: number;
}): Promise<Paged<AdminPrivatePhotoRow>> {
  return adminRpc<Paged<AdminPrivatePhotoRow>>('admin_list_private_photos', {
    p_status: args.status ?? null,
    p_query: args.query ?? null,
    p_limit: args.limit ?? 20,
    p_offset: args.offset ?? 0,
  });
}

export function adminGetPrivatePhoto(photoId: string): Promise<AdminPrivatePhotoDetail> {
  return adminRpc<AdminPrivatePhotoDetail>('admin_get_private_photo', { p_photo_id: photoId });
}

/**
 * İlanı diğer kullanıcıların listelerinden gizler veya yeniden görünür yapar.
 * Satıcıya bildirim gitmez; ilan satıcıda (ve satın aldıysa alıcıda) görünmeye
 * devam eder. feed.moderate yetkisi gerekir ve karar denetim kaydına yazılır.
 */
export function adminSetPrivatePhotoFeedHidden(
  photoId: string,
  hidden: boolean,
  reason: string
): Promise<{ feed_hidden: boolean }> {
  return adminRpc<{ feed_hidden: boolean }>('admin_set_private_photo_feed_hidden', {
    p_photo_id: photoId,
    p_hidden: hidden,
    p_reason: reason,
  });
}

/**
 * İlanı kullanıcı erişimine tamamen kapatır (status='removed'). Satıcı, alıcı
 * ve diğer kullanıcılar içeriğe ulaşamaz; orijinal dosya arşivde kalır. İşlem
 * `private_photos.delete` yetkisi ister, gerekçe denetim kaydına yazılır ve
 * ilana ait açık şikâyetler kapatılır.
 */
export function adminDeletePrivatePhoto(
  photoId: string,
  reason: string
): Promise<{ id: string; status: string }> {
  return adminRpc<{ id: string; status: string }>('admin_delete_private_photo', {
    p_photo_id: photoId,
    p_reason: reason,
  });
}

async function adminAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new DataError('errors.sessionRequired');
  return token;
}

/** Yönetici denetim ucu; satıcı/alıcı ucundan ayrıdır ve indirme sunmaz. */
export function adminPrivatePhotoMediaUrl(photoId: string): string {
  return `${env.mediaApiUrl}/admin/private-photo/${encodeURIComponent(photoId)}`;
}

/**
 * Orijinali uygulama içi görüntüleme için yerel adrese çevirir (web: blob,
 * native: önbellek dosyası). İndirme/paylaşım düğmesi yoktur; ekran koruması
 * çağırılan ekranda açılır.
 */
export async function loadAdminPrivatePhotoUri(photoId: string): Promise<string> {
  const token = await adminAccessToken();
  const url = adminPrivatePhotoMediaUrl(photoId);
  if (Platform.OS === 'web') {
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new DataError('privatePhotos.errors.notAvailable');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }
  const FileSystem = await import('expo-file-system/legacy');
  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  if (!directory) throw new DataError('privatePhotos.errors.download');
  const target = `${directory}sigo-admin-review-${photoId}.jpg`;
  const downloaded = await FileSystem.downloadAsync(url, target, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (downloaded.status < 200 || downloaded.status >= 300) {
    throw new DataError('privatePhotos.errors.notAvailable');
  }
  return downloaded.uri;
}
