import { supabase } from './supabase';

/**
 * Web yönetim paneli Özel Koleksiyon yardımcıları.
 *
 * Orijinal içerik yalnızca medya işçisinin `/admin/private-photo/<id>` ucu
 * üzerinden ve yöneticinin kendi oturum jetonuyla akıtılır; indirme bağlantısı
 * üretilmez. Liste/detay RPC'leri `admin_list_private_photos` ve
 * `admin_get_private_photo` sunucudaki yetki kontrollerini uygular.
 */

const MEDIA_API_URL = (
  import.meta.env.VITE_MEDIA_API_URL?.trim() || 'https://tire.litxtech.com'
).replace(/\/+$/, '');

/**
 * Tarayıcı, medya işçisinin farklı kökenli yanıtını CORS başlığı olmadan
 * okuyamaz. Bu yüzden orijinal, admin kökenindeki `/__media/private-photo/<id>`
 * vekilinden istenir; vekil kendi kapı çerezimizi ve yönetici oturum jetonumuzu
 * doğrulayıp akışı medya işçisinden aktarır.
 */
function privatePhotoOriginalUrl(photoId: string): string {
  const base =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : MEDIA_API_URL;
  return `${base}/__media/private-photo/${encodeURIComponent(photoId)}`;
}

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

export const PRIVATE_PHOTO_STATUS_OPTIONS = [
  { value: '', label: 'Tüm durumlar' },
  { value: 'active', label: 'Yayında' },
  { value: 'sold', label: 'Satıldı' },
  { value: 'withdrawn', label: 'Çekildi' },
  { value: 'removed', label: 'Kaldırıldı / Silindi' },
];

const PRIVATE_PHOTO_STATUS_LABELS: Record<string, string> = {
  active: 'Yayında',
  sold: 'Satıldı',
  withdrawn: 'Çekildi',
  removed: 'Kaldırıldı',
};

export function privatePhotoStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return PRIVATE_PHOTO_STATUS_LABELS[status] ?? status;
}

export function privatePhotoStatusTone(
  status: string | null | undefined,
): 'green' | 'amber' | 'red' | 'gray' {
  switch (status) {
    case 'active':
      return 'green';
    case 'sold':
      return 'amber';
    case 'withdrawn':
      return 'amber';
    case 'removed':
      return 'red';
    default:
      return 'gray';
  }
}

/**
 * Yönetici orijinal görüntüleme ucundan içeriği çeker ve görüntülenebilir bir
 * blob adresine çevirir. Dönen adres, çağıran tarafça `URL.revokeObjectURL`
 * ile serbest bırakılmalıdır.
 */
export async function loadPrivatePhotoOriginal(photoId: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Oturumunuz sona erdi. Yeniden giriş yapın.');
  const response = await fetch(privatePhotoOriginalUrl(photoId), {
    method: 'GET',
    headers: { authorization: `Bearer ${token}` },
    credentials: 'same-origin',
  });
  if (!response.ok) {
    throw new Error('Orijinal içeriğe ulaşılamadı. Arşivde dosya olmayabilir veya oturumunuz süresi dolmuş olabilir.');
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
