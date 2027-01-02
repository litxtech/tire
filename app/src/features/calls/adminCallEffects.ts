import { mediaApiFetch } from '@/services/apiClient';
import type { CallEffectCatalogItem, CallEffectCatalogPayload } from './effectCatalog';

/**
 * Yönetici canlı efekt kataloğu istemcisi.
 *
 * Worker `/admin/call-effects/catalog` ucu R2'deki katalogu döndürür; POST ile
 * tek efekt eklenir/güncellenir/gizlenir veya `removeId` ile kayıt kaldırılır.
 * Kayıt anında canlı kataloğa yazılır; istemciler bir sonraki katalog
 * tazelemesinde yeni efekti galeri ve görüşmelere ekler.
 */
const ADMIN_CATALOG_PATH = '/admin/call-effects/catalog';

function jsonPost(body: unknown) {
  return {
    method: 'POST' as const,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs: 30_000,
  };
}

export function fetchAdminCallEffectsCatalog(): Promise<CallEffectCatalogPayload> {
  return mediaApiFetch<CallEffectCatalogPayload>(ADMIN_CATALOG_PATH, { timeoutMs: 30_000 });
}

export function saveAdminCallEffect(
  effect: CallEffectCatalogItem
): Promise<CallEffectCatalogPayload> {
  return mediaApiFetch<CallEffectCatalogPayload>(ADMIN_CATALOG_PATH, jsonPost({ effect }));
}

export function removeAdminCallEffect(id: string): Promise<CallEffectCatalogPayload> {
  return mediaApiFetch<CallEffectCatalogPayload>(ADMIN_CATALOG_PATH, jsonPost({ removeId: id }));
}
