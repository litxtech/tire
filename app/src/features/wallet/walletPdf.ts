import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { TranslationKey, TranslationParams } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import { formatUsd } from '@/features/earnings/format';
import { EARNINGS_STATUS_KEYS } from '@/features/earnings/ui';
import type { EarningsOverview, EarningsTransaction } from '@/features/earnings/types';
import { EARNINGS_ENTRY_LABEL_KEYS } from './ui';
import {
  giftDisplayName,
  recipientDisplayName,
  sentGiftContextLabelKey,
  type SentGift,
} from './api';

type Translate = (key: TranslationKey, params?: TranslationParams) => string;

/**
 * Cüzdan PDF çıktıları (yayın kazançları, son yayın kazançları, gönderilen
 * hediyeler). Uygulama içi `expo-print` ile A4 dikey HTML üretilir, ardından
 * sistem paylaşım sayfasıyla cihazdan dışarı aktarılır. Biçim, yönetici coin
 * raporu (`features/admin/walletCoinsPdf.ts`) ile aynı tekniktir: kendi kendine
 * yeten, satır içi stilli, sistem fontlu belge.
 */

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function dateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

function safeFilename(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${cleaned || 'sigo'}.pdf`;
}

const STYLE = `
    @page { size: A4 portrait; margin: 18px; }
    html { -webkit-text-size-adjust: 100%; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #2A0A18;
      margin: 0;
    }
    .brand { color: #FF1685; font-size: 19px; font-weight: 800; letter-spacing: -0.3px; }
    h1 { font-size: 15px; margin: 3px 0 2px; color: #2A0A18; }
    .meta { color: #9A6179; font-size: 9.5px; margin-bottom: 9px; }
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      background: #FFF0F6;
      border: 1px solid #FFD3E3;
      border-radius: 8px;
      padding: 8px 11px;
      margin-bottom: 10px;
    }
    .summary .cell { min-width: 96px; }
    .summary .k { display: block; color: #9A6179; font-size: 8.5px; margin-bottom: 1px; }
    .summary .v { display: block; color: #2A0A18; font-size: 11px; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    th {
      background: #FFE3EF;
      color: #5B2439;
      font-size: 8.5px;
      text-align: left;
      padding: 6px 5px;
      border: 1px solid #FFD3E3;
    }
    td {
      font-size: 8.5px;
      padding: 5px;
      border: 1px solid #F5DCE7;
      vertical-align: top;
    }
    tbody tr:nth-child(even) td { background: #FFF9FC; }
    tfoot td {
      background: #FFF0F6;
      font-weight: 800;
      border-top: 2px solid #FFD3E3;
    }
    .num { text-align: right; font-weight: 700; white-space: nowrap; }
    .sub { color: #9A6179; font-size: 8px; }
    .strike { text-decoration: line-through; color: #9A6179; }
    .note { color: #9A6179; font-size: 8.5px; margin: 8px 0 0; }
    .foot { margin-top: 10px; color: #B47A90; font-size: 8px; text-align: center; }
  `;

interface SummaryCell {
  label: string;
  value: string;
}

function documentHtml({
  title,
  generatedAtLabel,
  dir,
  summary,
  table,
  note,
  footer,
}: {
  title: string;
  generatedAtLabel: string;
  dir: 'rtl' | 'ltr';
  summary: SummaryCell[];
  table: string;
  note: string | null;
  footer: string;
}): string {
  const summaryHtml = summary.length
    ? `<div class="summary">${summary
        .map(
          (cell) =>
            `<div class="cell"><span class="k">${esc(cell.label)}</span><span class="v">${esc(cell.value)}</span></div>`
        )
        .join('')}</div>`
    : '';
  return `<!doctype html>
<html lang="tr" dir="${dir}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(title)}</title>
    <style>${STYLE}</style>
  </head>
  <body>
    <div class="brand">Sigo</div>
    <h1>${esc(title)}</h1>
    <div class="meta">${esc(generatedAtLabel)}</div>
    ${summaryHtml}
    ${table}
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
    <div class="foot">${esc(footer)}</div>
  </body>
</html>`;
}

async function shareHtmlPdf(html: string, filename: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    // Tarayıcıda dosya paylaşımı yoktur; sistem yazdırma penceresi PDF olarak
    // kaydetmeyi sağlar.
    await Print.printAsync({ html });
    return;
  }
  const result = await Print.printToFileAsync({
    html,
    base64: true,
    width: 595,
    height: 842,
  });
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
  if (!uri) throw new Error('pdf_empty');
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('sharing_unavailable');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
}

function usdOrDash(minor: number | null, locale: string): string {
  return minor === null ? '—' : formatUsd(minor, locale);
}

export interface EarningsStatementPdfInput {
  t: Translate;
  locale: string;
  isRTL: boolean;
  title: string;
  filenamePrefix: string;
  transactions: EarningsTransaction[];
  /** Tam kazanç ekranında cüzdan özeti de başlığa eklenir. */
  overview?: EarningsOverview | null;
  dialogTitle: string;
}

/**
 * Yayın kazançları dökümü. `overview` verilirse cüzdan özeti (toplam kazanç,
 * çekilebilir, bekleyen, işlemde, çekilen, komisyon) başlık kutusuna eklenir;
 * verilmezse (ör. genel bakıştaki "son yayın kazançları") liste toplamı yazılır.
 */
export async function shareEarningsStatementPdf({
  t,
  locale,
  isRTL,
  title,
  filenamePrefix,
  transactions,
  overview,
  dialogTitle,
}: EarningsStatementPdfInput): Promise<void> {
  const generatedAtLabel = t('wallet.pdf.generatedAt', {
    date: formatDateTimeValue(new Date().toISOString(), locale),
  });
  const summary: SummaryCell[] = overview
    ? [
        {
          label: t('earnings.totalEarnings'),
          value: formatUsd(overview.totals.netMinor, locale),
        },
        {
          label: t('earnings.withdrawable'),
          value: formatUsd(overview.wallet.availableMinor, locale),
        },
        {
          label: t('earnings.pending'),
          value: formatUsd(overview.wallet.pendingMinor, locale),
        },
        {
          label: t('earnings.inTransaction'),
          value: formatUsd(overview.wallet.inTransactionMinor, locale),
        },
        {
          label: t('earnings.withdrawn'),
          value: formatUsd(overview.wallet.withdrawnMinor, locale),
        },
        {
          label: t('earnings.commission'),
          value: formatUsd(overview.totals.commissionMinor, locale),
        },
      ]
    : (() => {
        const netMinor = transactions.reduce((sum, entry) => sum + (entry.netMinor ?? 0), 0);
        return [
          {
            label: t('wallet.pdf.summaryCount'),
            value: formatNumberValue(transactions.length, locale),
          },
          { label: t('wallet.pdf.summaryNet'), value: formatUsd(netMinor, locale) },
        ];
      })();

  let grossTotal = 0;
  let commissionTotal = 0;
  let netTotal = 0;
  let rows = '';
  for (const entry of transactions) {
    const gross = entry.grossMinor;
    const commission = entry.commissionMinor;
    const net = entry.netMinor;
    grossTotal += gross ?? 0;
    commissionTotal += commission ?? 0;
    netTotal += net ?? 0;
    const statusKey = EARNINGS_STATUS_KEYS[entry.status];
    rows += `<tr>
      <td>${esc(formatDateTimeValue(entry.createdAt, locale))}</td>
      <td>${esc(t(EARNINGS_ENTRY_LABEL_KEYS[entry.entryType]))}</td>
      <td class="num">${esc(usdOrDash(gross, locale))}</td>
      <td class="num">${esc(usdOrDash(commission, locale))}</td>
      <td class="num">${esc(usdOrDash(net, locale))}</td>
      <td>${esc(statusKey ? t(statusKey) : entry.status)}</td>
    </tr>`;
  }

  const headers = [
    t('wallet.detail.date'),
    t('wallet.pdf.colType'),
    t('wallet.pdf.colGross'),
    t('wallet.pdf.colCommission'),
    t('wallet.pdf.colNet'),
    t('wallet.detail.status'),
  ];
  const headHtml = `<thead><tr>${headers.map((label) => `<th>${esc(label)}</th>`).join('')}</tr></thead>`;
  const footHtml = transactions.length
    ? `<tfoot><tr>
        <td colspan="2">${esc(t('wallet.pdf.total'))}</td>
        <td class="num">${esc(formatUsd(grossTotal, locale))}</td>
        <td class="num">${esc(formatUsd(commissionTotal, locale))}</td>
        <td class="num">${esc(formatUsd(netTotal, locale))}</td>
        <td></td>
      </tr></tfoot>`
    : '';
  const table = `<table>${headHtml}<tbody>${rows}</tbody>${footHtml}</table>`;

  const html = documentHtml({
    title,
    generatedAtLabel,
    dir: isRTL ? 'rtl' : 'ltr',
    summary,
    table,
    // Sunucu son 100 kaydı döndürür; liste dolmuşsa toplamların son 100
    // kaydı kapsadığı açıkça yazılır.
    note:
      transactions.length >= 100
        ? t('wallet.pdf.limitNote', { count: transactions.length })
        : null,
    footer: t('wallet.pdf.footer'),
  });

  await shareHtmlPdf(
    html,
    safeFilename(`${filenamePrefix}-${dateStamp()}`),
    dialogTitle
  );
}

export interface SentGiftsStatementPdfInput {
  t: Translate;
  locale: string;
  isRTL: boolean;
  transactions: SentGift[];
  dialogTitle: string;
}

/** Gönderilen hediyeler dökümü: alıcı, kanal, adet, harcanan coin ve durum. */
export async function shareSentGiftsStatementPdf({
  t,
  locale,
  isRTL,
  transactions,
  dialogTitle,
}: SentGiftsStatementPdfInput): Promise<void> {
  const generatedAtLabel = t('wallet.pdf.generatedAt', {
    date: formatDateTimeValue(new Date().toISOString(), locale),
  });

  let quantityTotal = 0;
  let coinTotal = 0;
  let rows = '';
  for (const gift of transactions) {
    const reversed = gift.status === 'reversed';
    if (!reversed) {
      quantityTotal += gift.quantity;
      coinTotal += gift.totalCoins;
    }
    const quantityText =
      gift.quantity > 1
        ? `${giftDisplayName(gift, locale)} × ${formatNumberValue(gift.quantity, locale)}`
        : giftDisplayName(gift, locale);
    const coinsText = `${reversed ? '' : '-'}${formatNumberValue(gift.totalCoins, locale)}`;
    rows += `<tr>
      <td>${esc(formatDateTimeValue(gift.createdAt, locale))}</td>
      <td>${esc(quantityText)}</td>
      <td>${esc(recipientDisplayName(gift.recipient))}</td>
      <td>${esc(t(sentGiftContextLabelKey(gift.context)))}</td>
      <td class="num">${esc(formatNumberValue(gift.quantity, locale))}</td>
      <td class="num${reversed ? ' strike' : ''}">${esc(coinsText)}</td>
      <td>${esc(reversed ? t('wallet.sentGifts.reversed') : t('wallet.sentGifts.sent'))}</td>
    </tr>`;
  }

  const summary: SummaryCell[] = [
    {
      label: t('wallet.pdf.summaryCount'),
      value: formatNumberValue(transactions.length, locale),
    },
    { label: t('wallet.pdf.summaryCoins'), value: formatNumberValue(coinTotal, locale) },
  ];

  const headers = [
    t('wallet.detail.date'),
    t('wallet.pdf.colGift'),
    t('wallet.pdf.colRecipient'),
    t('wallet.pdf.colContext'),
    t('wallet.pdf.colQuantity'),
    t('wallet.pdf.colCoins'),
    t('wallet.detail.status'),
  ];
  const headHtml = `<thead><tr>${headers.map((label) => `<th>${esc(label)}</th>`).join('')}</tr></thead>`;
  const footHtml = transactions.length
    ? `<tfoot><tr>
        <td colspan="4">${esc(t('wallet.pdf.total'))}</td>
        <td class="num">${esc(formatNumberValue(quantityTotal, locale))}</td>
        <td class="num">${esc(formatNumberValue(coinTotal, locale))}</td>
        <td></td>
      </tr></tfoot>`
    : '';
  const table = `<table>${headHtml}<tbody>${rows}</tbody>${footHtml}</table>`;

  const html = documentHtml({
    title: t('wallet.sentGifts.title'),
    generatedAtLabel,
    dir: isRTL ? 'rtl' : 'ltr',
    summary,
    table,
    note: null,
    footer: t('wallet.pdf.footer'),
  });

  await shareHtmlPdf(
    html,
    safeFilename(`sigo-sent-gifts-${dateStamp()}`),
    dialogTitle
  );
}
