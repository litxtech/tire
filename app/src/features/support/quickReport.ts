import type * as ImagePicker from 'expo-image-picker';
import { resolveMediaContentType } from '@/features/messages/useChatMediaComposer';
import { uploadMedia } from '@/features/media/upload';
import type { SupportAttachment } from './api';

export const MAX_QUICK_ATTACHMENTS = 4;
/** Hızlı destek bildiriminin otomatik konusu en fazla bu kadar karakter alır. */
const MAX_AUTO_SUBJECT = 120;
const MIN_TICKET_SUBJECT = 3;

/** Gönderilmeden önce cihazda seçili duran ek. */
export interface QuickAttachment {
  id: string;
  kind: 'image' | 'video';
  uri: string;
  fileName: string;
  contentType: string;
  width: number | null;
  height: number | null;
}

/**
 * Seçici sonucunu destek eklerine çevirir. Sohbetle aynı MIME kuralları
 * kullanılır; Worker yalnızca izinli resim/video türlerini kabul eder.
 */
export function quickAttachmentsFromPicker(
  assets: ImagePicker.ImagePickerAsset[],
  limit: number
): QuickAttachment[] {
  const items: QuickAttachment[] = [];
  for (const asset of assets) {
    if (items.length >= limit) break;
    const kind: 'image' | 'video' | null =
      asset.type === 'video'
        ? 'video'
        : asset.type === 'image' || asset.type === 'livePhoto'
          ? 'image'
          : null;
    if (!kind) continue;
    const rawName = asset.fileName ?? `support-${Date.now()}-${items.length}.${kind === 'video' ? 'mp4' : 'jpg'}`;
    const contentType = resolveMediaContentType(kind, asset.mimeType, rawName);
    const fileName =
      contentType === 'image/jpeg' && /\.(heic|heif)$/i.test(rawName)
        ? rawName.replace(/\.(heic|heif)$/i, '.jpg')
        : rawName;
    items.push({
      id: `${Date.now()}-${items.length}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      uri: asset.uri,
      fileName,
      contentType,
      width: asset.width != null && Number.isFinite(asset.width) ? Math.round(asset.width) : null,
      height: asset.height != null && Number.isFinite(asset.height) ? Math.round(asset.height) : null,
    });
  }
  return items;
}

/**
 * Ekleri sırayla R2'ye yükler (`chat` klasörü zaten Worker izin listesinde;
 * ayrıca dağıtım gerekmez). İlk hata tüm gönderimi durdurur.
 */
export async function uploadQuickAttachments(
  attachments: QuickAttachment[]
): Promise<SupportAttachment[]> {
  const uploaded: SupportAttachment[] = [];
  for (const item of attachments.slice(0, MAX_QUICK_ATTACHMENTS)) {
    const result = await uploadMedia(
      { uri: item.uri, name: item.fileName, contentType: item.contentType },
      'chat'
    );
    uploaded.push({
      kind: item.kind,
      url: result.url,
      fileName: item.fileName,
      width: item.width,
      height: item.height,
    });
  }
  return uploaded;
}

/** İlk dolu satırı konu yapar; kısa kalırsa yerelleştirilmiş yedeğe düşer. */
export function quickTicketSubject(body: string, fallback: string): string {
  const firstLine = (body.trim().split(/\r?\n/)[0] ?? '').replace(/\s+/g, ' ').trim();
  const candidate = firstLine.length >= MIN_TICKET_SUBJECT ? firstLine : fallback.trim();
  const safe = candidate.length >= MIN_TICKET_SUBJECT ? candidate : 'Sigo';
  return safe.slice(0, MAX_AUTO_SUBJECT);
}
