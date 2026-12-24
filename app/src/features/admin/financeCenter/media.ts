import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { fcRpc, type Rec } from './api';
import { pdfImageDataUrl, resolvePdfImages } from '../pdfImages';
import { buildReportHtml, type MobileReportDoc } from './pdf';
import { archiveKindFor } from './reportBuilder';

export interface GeneratedPdf {
  uri: string;
  base64: string;
  numberOfPages: number;
}

export async function htmlToPdfFile(html: string): Promise<GeneratedPdf> {
  const result = await Print.printToFileAsync({
    html,
    base64: true,
    width: 595,
    height: 842,
  });
  return {
    uri: result.uri,
    base64: result.base64 ?? '',
    numberOfPages: result.numberOfPages ?? 0,
  };
}

/** Gerçek PDF dosyasını iOS/Android Share Sheet ile paylaşır (WhatsApp yüklüyse seçeneklerde görünür). */
export async function sharePdfFile(uri: string, dialogTitle = 'PDF paylaş'): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
}

export async function printPdfFile(uri: string): Promise<void> {
  await Print.printAsync({ uri });
}

export function safeCacheFilename(filename: string): string {
  const cleaned = filename.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').slice(0, 120);
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

export async function writeBase64PdfToCache(base64: string, filename: string): Promise<string> {
  const FileSystem = await import('expo-file-system/legacy');
  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!directory) throw new Error('Cihazda geçici dosya alanı bulunamadı.');
  const uri = `${directory}${safeCacheFilename(filename)}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
  return uri;
}

export async function generateReportPdf(doc: MobileReportDoc): Promise<GeneratedPdf> {
  // Avatarlar PDF'e gömülür: WebView uzak görselleri sayfaya yetiştiremeyebilir.
  const cellAvatars: (string | null | undefined)[] = [];
  for (const table of doc.tables) {
    for (const row of table.rows) {
      for (const cell of row) {
        if (cell && typeof cell === 'object') cellAvatars.push(cell.avatar);
      }
    }
    for (const cell of table.totals ?? []) {
      if (cell && typeof cell === 'object') cellAvatars.push(cell.avatar);
    }
  }
  const images = await resolvePdfImages(cellAvatars, 20);
  const subjectUrl = doc.subject?.avatarUrl?.trim() ?? '';
  const subjectImage = await pdfImageDataUrl(subjectUrl, 64);
  if (subjectUrl && subjectImage) images.set(subjectUrl, subjectImage);
  const html = buildReportHtml(doc, images);
  return htmlToPdfFile(html);
}

export interface ArchiveReportResult {
  report: Rec | null;
  error: string | null;
}

export async function archiveReportPdf(
  doc: MobileReportDoc,
  filename: string,
  base64: string,
  parameters: Record<string, unknown>
): Promise<ArchiveReportResult> {
  try {
    const res = await fcRpc<Rec>('finance_save_report', {
      p_report_kind: archiveKindFor(doc.kind),
      p_title: doc.title,
      p_format: 'pdf',
      p_from_date: doc.fromDate,
      p_to_date: doc.toDate,
      p_timezone: doc.timezone,
      p_parameters: { report_selector: doc.kind, ...parameters },
      p_summary: { cards: doc.summary.slice(0, 8) },
      p_filename: filename,
      p_content_base64: base64,
    });
    return { report: (res.report ?? null) as Rec | null, error: null };
  } catch (err) {
    return { report: null, error: err instanceof Error ? err.message : 'Rapor arşivlenemedi.' };
  }
}

export async function loadArchivedReportFile(reportId: string, filename: string): Promise<string> {
  const res = await fcRpc<Rec>('finance_get_report', { p_id: reportId });
  const content = typeof res.content_base64 === 'string' ? res.content_base64 : '';
  if (!content) throw new Error('Arşivlenmiş rapor içeriği bulunamadı.');
  const storedName = typeof res.report?.filename === 'string' && res.report.filename ? res.report.filename : filename;
  return writeBase64PdfToCache(content, storedName || `${reportId}.pdf`);
}
