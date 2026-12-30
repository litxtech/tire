/**
 * Yönetici sohbet medyasını tek ZIP arşivi olarak indirme (mobil).
 *
 * Akış: sunucudan medya listesi (`api.ts`, `chats.view` yetkisi sunucuda) →
 * her ek önbellek klasörüne indirilir → `zipCore` ile diske "stored" ZIP yazılır →
 * iOS/Android paylaşma ekranı açılır (Dosyalar/WhatsApp/Mail…). Dosyalar iş bitince
 * silinir; arşiv telefonun kalıcı depolama alanına yalnızca kullanıcı kaydederse geçer.
 *
 * Neden ZIP: yönetici telefonu kullandığı için 200 ayrı indirme dosya uygulamasında
 * kaybolur; tek arşiv tek dokunuşla paylaşılır. Medya zaten sıkıştırılmış olduğundan
 * deflate'e gerek yok (bkz. `admin/src/lib/zip.ts` — web panelindeki aynı tasarım).
 *
 * Sınırlar telefonda web'den daha düşüktür (200 dosya / 200 MB): düşük depolama
 * alanlı cihazlarda paylaşma ekranının çalışabilmesi için arşiv tek parça hâlinde
 * diskte durmak zorundadır.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { listChatMedia, type ChatMediaRow } from './api';
import { FileZipSink, FileZipSource } from './expoZip';
import { StoredZipWriter, textSource } from './zipCore';

/** Bir arşivde taşınan en fazla dosya sayısı. */
export const CHAT_MEDIA_MAX_FILES = 200;
/** Bir arşivde taşınan en fazla bayt (telefonda muhafazakar). */
export const CHAT_MEDIA_MAX_BYTES = 200 * 1024 * 1024;
/** Eşzamanlı indirme sayısı; mobil bağlantıyı kilitlememek için düşük tutulur. */
const PARALLEL = 2;
/** İndirme geçici klasörünün adı için sohbet kimliği kısaltması. */
const ID_PREFIX = 8;

export type ChatMediaExportStage = 'listing' | 'downloading' | 'packing' | 'sharing';

export interface ChatMediaExportProgress {
  stage: ChatMediaExportStage;
  done: number;
  total: number;
  bytes: number;
}

export interface ChatMediaExportResult {
  /** Arşiv dosya adı (paylaşma ekranında başlık olarak da kullanılır). */
  filename: string;
  files: number;
  /** İndirilen medya baytı. */
  bytes: number;
  /** ZIP dosyasının disk boyutu. */
  archiveBytes: number;
  failed: number;
  total: number;
  truncated: boolean;
}

export interface ChatMediaExportOptions {
  conversationId: string;
  /** image | video | audio | file | other; null = sohbetin tüm medyası. */
  kind?: string | null;
  onProgress?: (progress: ChatMediaExportProgress) => void;
}

const CONTENT_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'application/pdf': 'pdf',
};

/** Arşiv içi Türkçe tür etiketi (web panelindeki arşivle aynı adlandırma). */
const KIND_LABEL: Record<string, string> = {
  image: 'resim',
  video: 'video',
  audio: 'ses',
  file: 'dosya',
  other: 'dosya',
};

let activeCancel: (() => void) | null = null;

/** Çalışan indirmeyi durdurur; tamamlanmış bir aşamada boş bir işlemdir. */
export function cancelChatMediaExport(): void {
  activeCancel?.();
}

/** Şu anda bir arşiv üretimi sürüyor mu (buton durumunu korumak için). */
export function isChatMediaExportRunning(): boolean {
  return activeCancel !== null;
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0');
}

/** 2026-12-28 14:05 → 2026-12-28_14-05 (dosya adında iki nokta olamaz). */
function stampOf(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(
    date.getHours()
  )}-${pad(date.getMinutes())}`;
}

/** Dosya adını güvenli yapar: ayraç, iki nokta ve kontrol karakterleri gider. */
function safeName(raw: string, limit = 72): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'dosya').slice(0, limit);
}

function extensionFor(row: ChatMediaRow): string {
  const fromName = row.file_name?.match(/\.([A-Za-z0-9]{1,5})$/)?.[1];
  if (fromName) return `.${fromName.toLowerCase()}`;
  const fromType = CONTENT_EXTENSIONS[(row.content_type ?? '').toLowerCase()];
  if (fromType) return `.${fromType}`;
  const fromUrl = row.url.match(/\.([A-Za-z0-9]{1,5})(?:\?|$)/)?.[1];
  return `.${(fromUrl ?? 'bin').toLowerCase()}`;
}

function senderLabel(row: ChatMediaRow): string {
  const name = `${row.sender_first_name ?? ''} ${row.sender_last_name ?? ''}`.trim();
  return row.sender_username ? `@${row.sender_username}` : name || 'bilinmeyen';
}

function readableBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function deleteQuietly(target: File): void {
  try {
    if (target.exists) target.delete();
  } catch {
    // Önbellek dosyası silinemezse sistem zaten temizler; indirme akışını bozmayız.
  }
}

interface StagedMedia {
  row: ChatMediaRow;
  file: File;
  bytes: number;
  order: number;
  name: string;
}

/**
 * Sohbetin tüm görsel/video/dosyalarını tek ZIP olarak indirir ve paylaşma
 * ekranını açar. Hatalar kod olarak fırlatılır (`chatMediaExportErrorText`
 * Türkçe karşılığını verir); iptal `export_cancelled` kodudur.
 */
export async function exportChatMedia(
  options: ChatMediaExportOptions
): Promise<ChatMediaExportResult> {
  const onProgress = options.onProgress ?? (() => undefined);
  const kind = options.kind ?? null;

  if (activeCancel) throw new Error('export_busy');
  const controller = new AbortController();
  let aborted = false;
  activeCancel = () => {
    aborted = true;
    controller.abort();
  };

  const folder = new Directory(
    Paths.cache,
    `sigo-medya-${options.conversationId.slice(0, ID_PREFIX)}-${stampOf(null)}`
  );
  const staged: StagedMedia[] = [];
  let failed = 0;
  let bytes = 0;
  let archiveBytes = 0;
  let filename = '';

  try {
    try {
      folder.create({ intermediates: true });
    } catch {
      // Klasör varsa sorun yok; yoksa ilk indirme zaten hata verir ve kullanıcı görür.
    }

    onProgress({ stage: 'listing', done: 0, total: 0, bytes: 0 });
    const listing = await listChatMedia(options.conversationId, {
      kind,
      maxFiles: CHAT_MEDIA_MAX_FILES,
      isAborted: () => aborted,
    });
    if (aborted) throw new Error('export_cancelled');
    if (!listing.rows.length) throw new Error('export_empty');
    onProgress({ stage: 'listing', done: listing.rows.length, total: listing.total, bytes: 0 });

    let cursor = 0;
    const rows = listing.rows;
    const workers: Promise<void>[] = [];
    for (let w = 0; w < Math.min(PARALLEL, rows.length); w += 1) {
      workers.push(
        (async () => {
          for (;;) {
            if (aborted) return;
            const index = cursor;
            cursor += 1;
            if (index >= rows.length) return;
            const row = rows[index];
            const target = new File(folder, `${pad(index + 1, 4)}${extensionFor(row)}`);
            try {
              await File.downloadFileAsync(row.url, target, {
                idempotent: true,
                signal: controller.signal,
              });
              const size = target.size;
              if (!target.exists || size <= 0) {
                deleteQuietly(target);
                failed += 1;
              } else if (bytes + size > CHAT_MEDIA_MAX_BYTES) {
                deleteQuietly(target);
                failed += 1;
              } else {
                bytes += size;
                staged.push({ row, file: target, bytes: size, order: index + 1, name: '' });
              }
            } catch {
              deleteQuietly(target);
              failed += 1;
            }
            onProgress({
              stage: 'downloading',
              done: Math.min(cursor, rows.length),
              total: rows.length,
              bytes,
            });
          }
        })()
      );
    }
    await Promise.all(workers);
    if (aborted) throw new Error('export_cancelled');
    if (!staged.length) throw new Error(failed ? 'export_no_files_downloaded' : 'export_empty');

    staged.sort((a, b) => a.order - b.order);
    const usedNames = new Set<string>();
    for (const item of staged) {
      const order = pad(item.order, 4);
      const kindLabel = KIND_LABEL[item.row.kind] ?? item.row.kind ?? 'dosya';
      const base = safeName(item.row.file_name ?? `${item.row.id}${extensionFor(item.row)}`);
      const withExt = /\.[A-Za-z0-9]{1,5}$/.test(base) ? base : `${base}${extensionFor(item.row)}`;
      let name = `${order}_${stampOf(item.row.message_created_at)}_${kindLabel}_${withExt}`;
      let bump = 2;
      while (usedNames.has(name)) {
        name = `${order}_${stampOf(item.row.message_created_at)}_${kindLabel}_${bump}_${withExt}`;
        bump += 1;
      }
      usedNames.add(name);
      item.name = name;
    }

    const manifest = buildManifest(options.conversationId, kind, staged, listing.total);
    filename = `sigo-medya-${options.conversationId.slice(0, ID_PREFIX)}-${
      kind ?? 'tumu'
    }-${stampOf(null)}.zip`;
    const zipFile = new File(folder, filename);
    const sink = new FileZipSink(zipFile);
    const writer = new StoredZipWriter(sink);

    try {
      await writer.add({ name: 'icerik.txt', source: textSource(manifest), modified: new Date() });
      let packed = 0;
      for (const item of staged) {
        if (aborted) throw new Error('export_cancelled');
        const source = new FileZipSource(item.file);
        try {
          await writer.add({
            name: item.name,
            source,
            modified: new Date(item.row.message_created_at),
          });
        } finally {
          source.close();
        }
        packed += 1;
        onProgress({ stage: 'packing', done: packed, total: staged.length, bytes });
      }
      archiveBytes = await writer.finish();
    } finally {
      sink.close();
    }

    if (aborted) throw new Error('export_cancelled');
    onProgress({ stage: 'sharing', done: staged.length, total: staged.length, bytes });
    const available = await Sharing.isAvailableAsync();
    if (!available) throw new Error('export_share_unavailable');
    await Sharing.shareAsync(zipFile.uri, {
      mimeType: 'application/zip',
      UTI: 'com.pkware.zip-archive',
      dialogTitle: filename,
    });

    return {
      filename,
      files: staged.length,
      bytes,
      archiveBytes,
      failed,
      total: listing.total,
      truncated: listing.truncated,
    };
  } finally {
    activeCancel = null;
    for (const item of staged) deleteQuietly(item.file);
    if (filename) {
      try {
        const produced = new File(folder, filename);
        deleteQuietly(produced);
      } catch {
        // Paylaşma ekranı dosyayı kopyalamış olabilir; silinemese de zarar vermez.
      }
    }
    try {
      if (folder.exists) folder.delete();
    } catch {
      // Boş klasör kalsa bile önbellekten zamanla düşer.
    }
  }
}

/** Kanıt dosyası: hangi dosya, ne zaman, kim, hangi mesajla geldi. */
function buildManifest(
  conversationId: string,
  kind: string | null,
  staged: StagedMedia[],
  total: number
): string {
  const lines = [
    'Sigo yönetim — sohbet medyası dışa aktarımı (mobil)',
    `Sohbet: ${conversationId}`,
    `Filtre: ${kind ? KIND_LABEL[kind] ?? kind : 'tüm medya'}`,
    `Kayıt zamanı: ${new Date().toLocaleString('tr-TR')}`,
    `İndirilen: ${staged.length} dosya (${readableBytes(
      staged.reduce((sum, item) => sum + item.bytes, 0)
    )}) · Sunucuda toplam ${total} medya`,
    '',
    'No | Tarih | Gönderen | Tür | Dosya | Boyut | Mesaj',
  ];
  for (const item of staged) {
    const kindLabel = KIND_LABEL[item.row.kind] ?? item.row.kind ?? 'dosya';
    lines.push(
      [
        pad(item.order, 4),
        new Date(item.row.message_created_at).toLocaleString('tr-TR'),
        senderLabel(item.row),
        `${kindLabel}${item.row.deleted ? ' (silinmiş mesaj)' : ''}`,
        item.name,
        readableBytes(item.bytes),
        (item.row.message_body ?? '').replace(/\s+/g, ' ').slice(0, 120),
      ].join(' | ')
    );
  }
  return lines.join('\r\n');
}

/** Arşiv hatalarını yöneticinin okuyacağı Türkçe karşılığına çevirir. */
export function chatMediaExportErrorText(caught: unknown): string {
  const code = caught instanceof Error ? caught.message : String(caught ?? '');
  if (code === 'export_cancelled') return 'İndirme iptal edildi.';
  if (code === 'export_busy') return 'Zaten bir arşiv hazırlanıyor; önce onu bitirin.';
  if (code === 'export_empty') return 'Bu sohbette indirilecek medya yok.';
  if (code === 'export_no_files_downloaded')
    return 'Dosyalar sunucudan indirilemedi (bağlantı süresi dolmuş olabilir). Sohbeti açıp tekrar deneyin.';
  if (code === 'export_share_unavailable') return 'Bu cihazda dosya paylaşımı kullanılamıyor.';
  if (code === 'zip_too_large') return 'Arşiv 4 GB sınırını aştı; filtreyi daraltın.';
  if (code === 'zip_too_many_files') return 'Çok fazla dosya; arşivi tür tür alın.';
  if (code === 'zip_size_mismatch') return 'Dosya indirilirken eksik kalmış; tekrar deneyin.';
  if (/chat_not_found/i.test(code)) return 'Sohbet bulunamadı.';
  if (/forbidden|not_authenticated|chats\.view/i.test(code))
    return 'Bu sohbet için yönetici yetkin doğrulanamadı.';
  return 'Medya arşivi oluşturulamadı. Birazdan tekrar deneyin.';
}
