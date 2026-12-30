/**
 * Cüzdan belgeleri kovası ortak sabitleri. Hem kullanıcı cüzdanı belge kartı
 * hem de çekim tamamlama akışı (ödeme gönderim belgesi) aynı kuralları kullanır.
 */
export const WALLET_DOCUMENTS_BUCKET = 'wallet-documents';
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const MIME_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
export const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export function randomId(): string {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${hex()}-${hex()}${hex()}${hex()}`;
}

export function resolveMimeType(file: File): string | null {
  const declared = (file.type || '').toLowerCase();
  if (MIME_BY_TYPE[declared]) return declared;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? null;
}
