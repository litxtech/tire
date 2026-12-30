import { rpc } from './rpc';
import { buildStoredZip, saveBlob, type ZipInputFile } from './zip';

/**
 * Sohbet mediasını toplu indirme (yalnızca web yönetim paneli).
 *
 * Akış: `admin_get_chat_conversation_media` RPC'si sayfa sayfa tüm medya
 * satırlarını çeker (sunucu tarafında `admin_require('chats.view')` yetkisi
 * uygulanır), sonra her dosya tarayıcıda blob olarak indirilir ve tek bir ZIP
 * olarak kaydedilir. Ham Supabase depo adresleri kullanılır; panelin CSP
 * ayarı `https://*.supabase.co` kökenlerine izni zaten veriyor.
 *
 * Neden ZIP: yönetici telefonu kullandığında 200 ayrı indirme dosya
 * uygulamasında kaybolur; tek arşiv hem mobil hem masaüstünde tek dokunuşla
 * açılır. Medya zaten sıkıştırılmış olduğu için depolama (stored) yöntemi
 * yeterlidir.
 */

const PAGE_LIMIT = 120;
const MAX_FILES = 600;
const MAX_BYTES = 600 * 1024 * 1024;
const PARALLEL = 3;

/** Bir dışa aktarımda taşınan en fazla dosya sayısı (panelde de bildirilir). */
export const MEDIA_EXPORT_LIMIT = MAX_FILES;

export interface MediaExportRow {
  id: string;
  kind: string;
  url: string;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  message_id: string;
  message_created_at: string;
  message_body: string | null;
  deleted: boolean;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
}

export interface MediaExportProgress {
  stage: 'listing' | 'downloading' | 'packing';
  done: number;
  total: number;
}

export interface MediaExportResult {
  filename: string;
  files: number;
  bytes: number;
  failed: number;
  total: number;
  truncated: boolean;
}

interface MediaPage {
  total: number;
  limit: number;
  offset: number;
  rows: MediaExportRow[];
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

const KIND_LABEL: Record<string, string> = {
  image: 'resim',
  video: 'video',
  audio: 'ses',
  file: 'dosya',
  other: 'dosya',
};

/** Dosya adını güvenli yapar: ayraç, iki nokta ve kontrol karakterleri gider. */
function safeName(raw: string, limit = 72): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'dosya').slice(0, limit);
}

function extensionFor(row: MediaExportRow): string {
  const fromName = row.file_name?.match(/\.([A-Za-z0-9]{1,5})$/)?.[1];
  if (fromName) return fromName.toLowerCase();
  const fromType = CONTENT_EXTENSIONS[(row.content_type ?? '').toLowerCase()];
  if (fromType) return fromType;
  const fromUrl = row.url.match(/\.([A-Za-z0-9]{1,5})(?:\?|$)/)?.[1];
  return (fromUrl ?? 'bin').toLowerCase();
}

/** 2026-12-28 14:05 → 2026-12-28_14-05 (dosya adında iki nokta olamaz). */
function stampOf(iso: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(
    date.getHours()
  )}-${pad(date.getMinutes())}`;
}

function senderLabel(row: MediaExportRow): string {
  const name = `${row.sender_first_name ?? ''} ${row.sender_last_name ?? ''}`.trim();
  return row.sender_username ? `@${row.sender_username}` : name || 'bilinmeyen';
}

/** 1536 → "1.5 KB", 20971520 → "20.0 MB" (panelin diğer byte gösterimiyle aynı). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** Sunucu 120'lik sayfalara izin verir; hepsi çekilene kadar döner. */
async function listAllMedia(
  conversationId: string,
  kind: string | null,
  onProgress: (progress: MediaExportProgress) => void,
  signal: { aborted: boolean }
): Promise<{ rows: MediaExportRow[]; total: number }> {
  const rows: MediaExportRow[] = [];
  let total = Number.POSITIVE_INFINITY;
  let offset = 0;
  while (rows.length < total && rows.length < MAX_FILES && !signal.aborted) {
    const page = await rpc<MediaPage>('admin_get_chat_conversation_media', {
      p_conversation_id: conversationId,
      p_kind: kind,
      p_limit: PAGE_LIMIT,
      p_offset: offset,
    });
    total = page.total ?? 0;
    if (!page.rows?.length) break;
    rows.push(...page.rows);
    offset += page.rows.length;
    onProgress({ stage: 'listing', done: Math.min(rows.length, MAX_FILES), total });
  }
  return { rows: rows.slice(0, MAX_FILES), total: Number.isFinite(total) ? total : rows.length };
}

async function fetchOne(url: string): Promise<Blob | null> {
  try {
    const response = await fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow' });
    if (!response.ok) return null;
    const blob = await response.blob();
    return blob.size ? blob : null;
  } catch {
    // CORS engeli, ağ hatası veya süresi dolmuş bağlantı: dosya atlanır.
    return null;
  }
}

/** Küçük bir eşzamanlı kuyruk: mobil bağlantıyı kilitlemeden akış sağlar. */
async function mapLimited<T, R>(
  items: T[],
  worker: (item: T, index: number) => Promise<R>,
  limit: number
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

export interface MediaExportOptions {
  conversationId: string;
  /** image | video | other | file | audio; null = tüm sohbet medyası. */
  kind: string | null;
  onProgress?: (progress: MediaExportProgress) => void;
  /** İptal işareti; uzun indirmelerde kullanıcı butonla durdurabilir. */
  signal?: { aborted: boolean };
}

/**
 * Sohbetin tüm görsel/video/dosyalarını tek ZIP olarak indirir.
 * Dönen `failed` sayısı, indirilemeyen (süresi dolmuş/erişilemez) dosyalardır.
 */
export async function exportConversationMedia(
  options: MediaExportOptions
): Promise<MediaExportResult> {
  const onProgress = options.onProgress ?? (() => undefined);
  const signal = options.signal ?? { aborted: false };

  const { rows, total } = await listAllMedia(options.conversationId, options.kind, onProgress, signal);
  if (signal.aborted) throw new Error('export_cancelled');

  const manifestLines = [
    'Sigo yönetim paneli — sohbet medyası dışa aktarımı',
    `Sohbet: ${options.conversationId}`,
    `Filtre: ${options.kind ? KIND_LABEL[options.kind] ?? options.kind : 'tüm medya'}`,
    `Kayıt zamanı: ${new Date().toLocaleString('tr-TR')}`,
    `Dosya sayısı: ${rows.length} / ${total}`,
    '',
    'No | Tarih | Gönderen | Tür | Dosya | Boyut | Mesaj',
  ];

  const staged = await mapLimited(rows, async (row, index) => {
    if (signal.aborted) return null;
    const blob = await fetchOne(row.url);
    onProgress({
      stage: 'downloading',
      done: index + 1,
      total: rows.length,
    });
    return blob ? { row, blob, index } : null;
  }, PARALLEL);

  if (signal.aborted) throw new Error('export_cancelled');

  const entries: ZipInputFile[] = [];
  const usedNames = new Set<string>();
  let failed = 0;
  let bytes = 0;

  for (const item of staged) {
    if (!item) {
      failed += 1;
      continue;
    }
    if (bytes + item.blob.size > MAX_BYTES) {
      failed += 1;
      continue;
    }
    const order = String(item.index + 1).padStart(4, '0');
    const kindLabel = KIND_LABEL[item.row.kind] ?? item.row.kind ?? 'dosya';
    const base = safeName(item.row.file_name ?? `${item.row.id}.${extensionFor(item.row)}`);
    const withExt = /\.[A-Za-z0-9]{1,5}$/.test(base) ? base : `${base}.${extensionFor(item.row)}`;
    let name = `${order}_${stampOf(item.row.message_created_at)}_${kindLabel}_${withExt}`;
    let bump = 2;
    while (usedNames.has(name)) {
      name = `${order}_${stampOf(item.row.message_created_at)}_${kindLabel}_${bump}_${withExt}`;
      bump += 1;
    }
    usedNames.add(name);
    entries.push({ name, blob: item.blob, modified: new Date(item.row.message_created_at) });
    bytes += item.blob.size;
    manifestLines.push(
      `${order} | ${new Date(item.row.message_created_at).toLocaleString('tr-TR')} | ${senderLabel(
        item.row
      )} | ${kindLabel}${item.row.deleted ? ' (silinmiş mesaj)' : ''} | ${name} | ${formatBytes(
        item.blob.size
      )} | ${(item.row.message_body ?? '').replace(/\s+/g, ' ').slice(0, 120)}`
    );
  }

  if (!entries.length) {
    throw new Error(failed ? 'export_no_files_downloaded' : 'export_empty');
  }

  manifestLines.unshift(`İndirilen: ${entries.length} dosya (${formatBytes(bytes)})`, '');
  const manifest = new Blob([manifestLines.join('\r\n')], { type: 'text/plain;charset=utf-8' });

  onProgress({ stage: 'packing', done: entries.length, total: entries.length });
  const zip = await buildStoredZip([{ name: 'icerik.txt', blob: manifest }, ...entries]);

  const filename = `sigo-medya-${options.conversationId.slice(0, 8)}-${
    options.kind ?? 'tumu'
  }-${stampOf(new Date().toISOString())}.zip`;
  saveBlob(zip, filename);

  return {
    filename,
    files: entries.length,
    bytes,
    failed,
    total,
    truncated: total > rows.length,
  };
}

export function mediaExportErrorMessage(caught: unknown): string {
  const code = caught instanceof Error ? caught.message : String(caught ?? '');
  if (code === 'export_cancelled') return 'İndirme iptal edildi.';
  if (code === 'export_empty') return 'Bu sohbette indirilecek medya yok.';
  if (code === 'export_no_files_downloaded')
    return 'Dosyalar sunucudan indirilemedi (bağlantı süresi dolmuş olabilir). Galeriyi yenileyip tekrar dene.';
  if (code === 'zip_too_large') return 'Arşiv 4 GB sınırını aştı; filtreyi daraltarak tekrar dene.';
  if (code === 'zip_too_many_files') return 'Çok fazla dosya; filtreyi daralt (ör. yalnızca videolar).';
  return friendly(code);
}

/** Panelin geri kalanıyla aynı Türkçe hata tonu için küçük yerel eşleme. */
function friendly(code: string): string {
  if (/chat_not_found/i.test(code)) return 'Sohbet bulunamadı.';
  if (/forbidden|not_authenticated/i.test(code)) return 'Bu işlem için oturum/yetki doğrulanamadı.';
  return 'Medya dışa aktarılamadı. Birazdan tekrar dene.';
}
