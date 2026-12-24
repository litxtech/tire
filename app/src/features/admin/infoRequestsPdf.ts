import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  adminInfoDocUrls,
  infoFieldLabel,
  infoFieldTypeName,
  infoFieldValueText,
  infoGroupLabel,
  infoKindLabel,
  infoStatusMeta,
  type InfoFieldDef,
  type InfoRequestDetailData,
} from './infoRequests';
import { fmtDateTime, fmtNumber, shortId } from './format';
import { kycStatus } from './labels';
import { pdfAvatarHtml, pdfImageDataUrl, resolvePdfImages } from './pdfImages';

/**
 * Tek bilgi talebi PDF raporu — talep künyesi + ham beyan değerleri + yüklenen
 * görseller + revizyon geçmişi + KYC + admin notları.
 *
 * expo-print yerel WebView'de basdiği için görseller data URL olarak gömülür
 * (pdfImages.ts): uzak adresler baskı anında yüklenmeyebilir ve rapor
 * paylaşıldığında kaybolur. Başlıktaki avatar da aynı şekilde gömülür.
 * Yalnızca users.info_requests.manage ile çekilebilen detay verisinden üretilir.
 */

/** Raporu şişirmemek için gömülecek en fazla görsel sayısı. */
const MAX_PDF_DOCS = 12;

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Depo yolundan dosya adı (rapor altyazısında tam uuid yolu göstermeyiz). */
const fileName = (path: string): string => path.split('/').pop() ?? path;

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'talep'
  );
}

function dateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

const STYLE = `
    @page { size: A4 portrait; margin: 20px; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #241a33; margin: 0; }
    .brand { color: #7a2bd6; font-size: 18px; font-weight: 800; }
    h1 { font-size: 15px; margin: 3px 0; }
    h2 { font-size: 12px; margin: 14px 0 4px; color: #3a2f66; }
    .meta { color: #6b7280; font-size: 10px; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1edff; color: #3a2f66; font-size: 9.5px; text-align: left; padding: 6px 5px; border: 1px solid #e6e2f2; }
    td { font-size: 10px; padding: 6px 5px; border: 1px solid #efecf7; vertical-align: top; }
    td.k { width: 32%; background: #f7f5fc; font-weight: 700; color: #4b4560; }
    .sub { color: #7a748f; font-size: 8.5px; }
    .headrow { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .headright { text-align: center; font-size: 9px; color: #4b4560; max-width: 96px; }
    .headright .who { display: block; margin-top: 3px; font-weight: 700; color: #3a2f66; }
    .docs { display: flex; flex-wrap: wrap; gap: 8px; }
    .doc { width: 150px; }
    .doc img { width: 150px; height: 150px; object-fit: cover; border: 1px solid #e6e2f2; border-radius: 6px; }
    .doc .cap { display: block; color: #6b7280; font-size: 8px; margin-top: 2px; word-break: break-all; }
    .miss { width: 150px; height: 96px; border: 1px dashed #cfc8e6; border-radius: 6px; color: #9ca3af; font-size: 8.5px; display: flex; align-items: center; justify-content: center; text-align: center; padding: 4px; box-sizing: border-box; }
    .rev { margin-bottom: 6px; }
    .foot { margin-top: 10px; color: #9ca3af; font-size: 9px; text-align: center; }
  `;

function infoTable(rows: [string, string][]): string {
  return `<table>${rows
    .map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join('')}</table>`;
}

function fieldLabelFor(row: InfoRequestDetailData, key: string): InfoFieldDef | undefined {
  const catalogs = [row.submission?.catalog ?? [], row.request.field_catalog];
  for (const catalog of catalogs) {
    const found = catalog.find((field) => field.key === key);
    if (found) return found;
  }
  return undefined;
}

function buildHtml(
  detail: InfoRequestDetailData,
  images: Map<string, string>,
  docs: Map<string, string>,
  requestedByUsername?: string | null,
): string {
  const request = detail.request;
  const status = infoStatusMeta(request.status);
  const user = detail.user;
  const submission = detail.submission;
  const keys = Array.isArray(request.requested_fields) ? request.requested_fields : [];
  const kyc = detail.kyc;
  const kycMeta = kycStatus(kyc.status);

  const docTile = (path: string, caption: string): string => {
    const src = docs.get(path);
    return `<div class="doc">${
      src ? `<img src="${src}" alt=""/>` : '<div class="miss">Görsel alınamadı (dosya silinmiş veya erişilemiyor)</div>'
    }<span class="cap">${esc(caption)}</span></div>`;
  };
  const pathsOf = (value: string | string[] | null | undefined): string[] =>
    Array.isArray(value) ? value.filter((entry) => typeof entry === 'string' && entry) : [];

  const sections: string[] = [];

  sections.push(
    infoTable([
      ['Talep ID', `${request.id}`],
      ['Kısa ID', shortId(request.id)],
      ['Tür', infoKindLabel(request.kind)],
      ['Durum', `${status.label}${request.overdue ? ' (süresi geçti)' : ''}`],
      ['Kullanıcı', `${user?.display_name ?? user?.username ?? '—'}${user?.username ? ` (@${user.username})` : ''}`],
      ['Kullanıcı ID', request.user_id],
      ['Ülke', user?.country_code ? user.country_code.toUpperCase() : '—'],
      ['Talep eden', requestedByUsername ? `@${requestedByUsername}` : '—'],
      ['Oluşturma', fmtDateTime(request.created_at)],
      ['Son tarih', fmtDateTime(request.due_at)],
      ['Gönderim', fmtDateTime(request.submitted_at)],
      ['İnceleme', request.reviewed_at ? `${fmtDateTime(request.reviewed_at)}${request.review_note ? ` · ${request.review_note}` : ''}` : '—'],
      ['İptal', request.cancelled_at ? `${fmtDateTime(request.cancelled_at)}${request.cancel_reason ? ` · ${request.cancel_reason}` : ''}` : '—'],
      ['Belge isteniyor', request.require_documents ? 'Evet' : 'Hayır'],
      [
        'Gönderim geçmişi',
        `${fmtNumber(request.submission_count ?? 0)} gönderim · son revizyon ${fmtNumber(request.revision ?? 1)}${
          request.last_reopened_at ? ` · yeniden açılma ${fmtDateTime(request.last_reopened_at)}` : ''
        }`,
      ],
    ]),
  );
  if (request.message) {
    sections.push(`<h2>Talep mesajı</h2>${infoTable([['Mesaj', request.message]])}`);
  }

  const fieldRows = keys
    .map((key) => {
      const field = fieldLabelFor(detail, key);
      const value = submission?.values?.[key];
      const paths = pathsOf(value);
      const meta = field
        ? `${esc(key)} · ${esc(infoFieldTypeName(field.field_type))} · ${esc(infoGroupLabel(field.group))}${
            field.required ? ' · zorunlu' : ''
          }`
        : esc(key);
      const cell = paths.length
        ? `<div class="sub">${esc(infoFieldValueText(value))} · ${paths
            .map((path) => esc(fileName(path)))
            .join(', ')}<br>Aşağıdaki “Beyan görselleri” bölümünde gömülüdür.</div>`
        : esc(infoFieldValueText(value, 'Boş bırakılmış'));
      return `<tr>
        <td>${esc(field ? infoFieldLabel(field) : key)}<br><span class="sub">${meta}</span></td>
        <td>${cell}</td>
      </tr>`;
    })
    .join('');
  sections.push(
    `<h2>Talep edilen alanlar (${fmtNumber(keys.length)})</h2><table><thead><tr><th style="width:34%">Alan</th><th>Beyan edilen değer (ham)</th></tr></thead><tbody>${fieldRows || '<tr><td colspan="2">Alan seçilmemiş</td></tr>'}</tbody></table>`,
  );

  const docRows = (detail.documents ?? []).slice(0, MAX_PDF_DOCS);
  if (docRows.length) {
    sections.push(
      `<h2>Beyanda yüklenen görseller (${fmtNumber((detail.documents ?? []).length)})</h2><div class="docs">${docRows
        .map((doc) => {
          const field = fieldLabelFor(detail, doc.field_key);
          const caption = `${field ? infoFieldLabel(field) : doc.field_key} · rev. ${fmtNumber(doc.revision ?? 0)} · ${fmtDateTime(
            doc.registered_at,
          )}`;
          return docTile(doc.storage_path, caption);
        })
        .join('')}</div>${
        (detail.documents ?? []).length > MAX_PDF_DOCS
          ? `<div class="sub">Rapor boyutu için ilk ${MAX_PDF_DOCS} görsel gömüldü; kalanı panelde görüntülenebilir.</div>`
          : ''
      }`,
    );
  }

  const revisions = detail.revisions ?? [];
  if (revisions.length > 1) {
    const revRows = revisions
      .map((revision) => {
        const entries = Object.entries(revision.values ?? {});
        const listed = entries
          .map(([key, value]) => {
            const field = fieldLabelFor(detail, key);
            const paths = pathsOf(value);
            const shown = paths.length ? `${fmtNumber(paths.length)} görsel` : infoFieldValueText(value, '—');
            return `${field ? infoFieldLabel(field) : key}: ${shown}`;
          })
          .join(' · ');
        return `<tr>
          <td>${fmtNumber(revision.revision)}</td>
          <td>${esc(fmtDateTime(revision.submitted_at))}</td>
          <td>${fmtNumber(revision.field_count)}</td>
          <td>${esc(listed || '—')}</td>
        </tr>`;
      })
      .join('');
    sections.push(
      `<h2>Gönderim (revizyon) geçmişi</h2><table><thead><tr><th style="width:8%">Rev.</th><th style="width:20%">Tarih</th><th style="width:10%">Alan</th><th>Gönderilen değerler</th></tr></thead><tbody>${revRows}</tbody></table>`,
    );
  }

  if (submission?.document_kinds?.length) {
    sections.push(
      `<h2>Eklenen belge türleri</h2>${infoTable([['Belgeler', submission.document_kinds.join(', ')]])}`,
    );
  }

  const kycDocs = (kyc.documents ?? []).filter((doc) => doc.storage_path).slice(0, MAX_PDF_DOCS);
  sections.push(
    `<h2>KYC durumu</h2>` +
      infoTable([
        ['KYC', `${kycMeta.label} · belge sayısı ${fmtNumber((kyc.documents ?? []).length)}`],
        ['KYC gönderim', fmtDateTime(kyc.submitted_at)],
        ['KYC inceleme', fmtDateTime(kyc.reviewed_at)],
        ...((kyc.documents ?? []).map(
          (doc, index) =>
            [`Belge ${index + 1}`, `${doc.kind}${doc.mime_type ? ` · ${doc.mime_type}` : ''}${doc.uploaded_at ? ` · ${fmtDateTime(doc.uploaded_at)}` : ''}`] as [string, string],
        )),
      ]) +
      (kycDocs.length
        ? `<div class="docs" style="margin-top:8px">${kycDocs
            .map((doc) => docTile(doc.storage_path as string, `KYC · ${doc.kind} · ${fileName(doc.storage_path as string)}`))
            .join('')}</div>`
        : ''),
  );

  if (detail.admin_note_history.length > 0) {
    const historyRows = detail.admin_note_history
      .map(
        (entry) => `<tr>
          <td>${esc(fmtDateTime(entry.created_at))}</td>
          <td>${esc(entry.actor_username ? `@${entry.actor_username}` : '—')}</td>
          <td>${esc(entry.action ?? '—')}</td>
          <td>${esc(entry.note || '—')}</td>
        </tr>`,
      )
      .join('');
    sections.push(
      `<h2>Admin işlem/not geçmişi</h2><table><thead><tr><th style="width:22%">Tarih</th><th style="width:18%">Admin</th><th style="width:22%">İşlem</th><th>Not / neden</th></tr></thead><tbody>${historyRows}</tbody></table>`,
    );
  }

  const who = user?.display_name || user?.username || shortId(request.user_id);
  const headAvatar = pdfAvatarHtml(images, user?.avatar_url, { px: 64, name: who });

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>
    <div class="headrow">
      <div>
        <div class="brand">Sigo Chat</div>
        <h1>Bilgi Talebi Raporu — ${esc(infoKindLabel(request.kind))}</h1>
        <div class="meta">Oluşturma tarihi: ${esc(fmtDateTime(new Date().toISOString()))} · ${esc(user?.username ? `@${user.username}` : shortId(request.user_id))}</div>
      </div>
      ${headAvatar ? `<div class="headright">${headAvatar}<span class="who">${esc(user?.username ? `@${user.username}` : shortId(request.user_id))}</span></div>` : ''}
    </div>
    ${sections.join('\n')}
    <div class="foot">Ham beyan değerleri yalnızca users.info_requests.manage yetkisiyle görüntülenmiştir; her açılış denetim kaydına yazılır.</div>
  </body></html>`;
}

export async function createInfoRequestPdf(
  detail: InfoRequestDetailData,
  requestedByUsername?: string | null,
): Promise<{ uri: string; filename: string; shareText: string }> {
  const subjectUrl = detail.user?.avatar_url?.trim() ?? '';
  const images = new Map<string, string>();
  const subjectImage = await pdfImageDataUrl(subjectUrl, 72);
  if (subjectUrl && subjectImage) images.set(subjectUrl, subjectImage);

  // Beyan görselleri (info-request-docs) + KYC belgeleri (kyc-documents) gömülür.
  const infoPaths: string[] = [];
  for (const doc of detail.documents ?? []) infoPaths.push(doc.storage_path);
  const payloads: (Record<string, string | string[] | null> | undefined)[] = [
    detail.submission?.values,
    ...(detail.revisions ?? []).map((revision) => revision.values),
  ];
  for (const values of payloads) {
    if (!values) continue;
    for (const value of Object.values(values)) {
      if (Array.isArray(value)) infoPaths.push(...value.filter((entry) => typeof entry === 'string' && entry));
    }
  }
  const kycPaths = (detail.kyc.documents ?? [])
    .map((doc) => doc.storage_path)
    .filter((path): path is string => Boolean(path));
  const [infoUrls, kycUrls] = await Promise.all([
    adminInfoDocUrls(infoPaths.slice(0, MAX_PDF_DOCS), 'info-request-docs'),
    adminInfoDocUrls(kycPaths.slice(0, MAX_PDF_DOCS), 'kyc-documents'),
  ]);
  const signed = { ...infoUrls, ...kycUrls };
  const resolved = await resolvePdfImages(Object.values(signed), 360);
  const docs = new Map<string, string>();
  for (const [path, url] of Object.entries(signed)) {
    const dataUrl = resolved.get(url);
    if (dataUrl) docs.set(path, dataUrl);
  }

  const html = buildHtml(detail, images, docs, requestedByUsername);
  const stamp = dateStamp();
  const request = detail.request;
  const filename = `sigo-bilgi-talebi-${safeSlug(detail.user?.username || request.user_id)}-${stamp}.pdf`;
  const result = await Print.printToFileAsync({ html, base64: true, width: 595, height: 842 });
  let uri = result.uri;
  if (result.base64) {
    const FileSystem = await import('expo-file-system/legacy');
    const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
    if (directory) {
      const target = `${directory}${filename}`;
      await FileSystem.writeAsStringAsync(target, result.base64, { encoding: 'base64' });
      uri = target;
    }
  }
  const status = infoStatusMeta(request.status);
  const shareText = [
    `Sigo Chat bilgi talebi: ${infoKindLabel(request.kind)} (${status.label})`,
    detail.user?.username ? `Kullanıcı: @${detail.user.username}` : '',
    `Talep edilen alan: ${fmtNumber((request.requested_fields ?? []).length)}`,
    `Oluşturma: ${fmtDateTime(request.created_at)}`,
    `Son tarih: ${fmtDateTime(request.due_at)}`,
    'PDF dosyası ektedir; ham beyan değerleri raporda yer alır.',
  ]
    .filter(Boolean)
    .join('\n');
  return { uri, filename, shareText };
}

export async function shareInfoRequestPdf(uri: string, dialogTitle: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
}
