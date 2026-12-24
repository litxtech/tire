import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { fmtCoins, fmtDateTime, fmtDuration, fmtMoney, fmtNumber, shortId } from './format';
import { coinEntry } from './labels';
import { pdfAvatarHtml, pdfImageDataUrl, resolvePdfImages } from './pdfImages';
import type { WalletProvenanceData } from './walletCoins';
import { walletMovementDetail, walletSourceLabel } from './walletCoins';

/**
 * Coin kaynağı (provenance) PDF raporu — 20270228590000_wallet_transparency_queries.sql
 * RPC alanlarını A4 dikey HTML'e döker. Kullanıcı Mail Raporu (userMailsPdf) ile aynı teknikle:
 * kendi kendine yeten HTML, satır içi stil, sistem fontu.
 */

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'kullanici'
  );
}

function dateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

const STYLE = `
    @page { size: A4 portrait; margin: 18px; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #241a33; margin: 0; }
    .brand { color: #7a2bd6; font-size: 18px; font-weight: 800; }
    h1 { font-size: 15px; margin: 3px 0; }
    h2 { font-size: 12px; margin: 14px 0 4px; color: #3a2f66; }
    .meta { color: #6b7280; font-size: 10px; margin-bottom: 8px; }
    .summary { background: #f5f3ff; border: 1px solid #dcd7f5; border-radius: 6px; padding: 7px 9px; font-size: 10px; color: #3a2f66; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1edff; color: #3a2f66; font-size: 9.5px; text-align: left; padding: 6px 5px; border: 1px solid #e6e2f2; }
    td { font-size: 9.5px; padding: 5px; border: 1px solid #efecf7; vertical-align: top; }
    td.k { width: 32%; background: #f7f5fc; font-weight: 700; color: #4b4560; }
    tr:nth-child(even) td.r { background: #faf9fe; }
    .sub { color: #7a748f; font-size: 8.5px; }
    .headrow { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .headright { text-align: center; font-size: 9px; color: #4b4560; max-width: 96px; }
    .headright .who { display: block; margin-top: 3px; font-weight: 700; color: #3a2f66; }
    .peer { white-space: nowrap; }
    .num { text-align: right; font-weight: 700; white-space: nowrap; }
    .pos { color: #178a50; }
    .neg { color: #c0392b; }
    .foot { margin-top: 8px; color: #9ca3af; font-size: 9px; text-align: center; }
  `;

function infoTable(rows: [string, string][]): string {
  return `<table>${rows
    .map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join('')}</table>`;
}

function table(headers: string[], body: string): string {
  const head = `<thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>`;
  return `<table>${head}<tbody>${body}</tbody></table>`;
}

function signed(coins: number | null | undefined): string {
  const value = Number(coins ?? 0);
  return `${value > 0 ? '+' : ''}${fmtNumber(value)}`;
}

function buildHtml(data: WalletProvenanceData, images: Map<string, string>): string {
  const identity = data.identity;
  const wallet = data.wallet;
  const earningsWallet = data.earnings_wallet;
  const rec = data.reconciliation;
  const currency = earningsWallet.currency ?? 'USD';

  const sections: string[] = [];

  sections.push(
    infoTable([
      ['Kullanıcı', `${identity.display_name || identity.username || 'Bilinmeyen'}${identity.username ? ` (@${identity.username})` : ''}`],
      ['Kullanıcı ID', identity.user_id],
      ['Kısa ID', shortId(identity.user_id)],
      ['Ülke', identity.country_code ? identity.country_code.toUpperCase() : '—'],
      ['Dil', identity.language ? identity.language.toUpperCase() : '—'],
      ['Hesap durumu', identity.account_status || '—'],
      ['Kayıt tarihi', fmtDateTime(identity.created_at)],
    ]),
  );

  sections.push(
    `<h2>Cüzdan</h2>` +
      infoTable([
        ['Toplam coin', fmtCoins(wallet.total_coins)],
        ['Satın alınan coin', fmtCoins(wallet.purchased_coins)],
        ['Bonus coin', fmtCoins(wallet.bonus_coins)],
        ['Ömür boyu harcanan', fmtCoins(wallet.lifetime_spent_coins)],
        ['Cüzdan güncelleme', fmtDateTime(wallet.updated_at)],
      ]),
  );

  sections.push(
    `<h2>Kazanç cüzdanı</h2>` +
      infoTable([
        ['Para birimi', currency],
        ['Kullanılabilir', fmtMoney(earningsWallet.available_minor, currency)],
        ['Bekleyen', fmtMoney(earningsWallet.pending_minor, currency)],
        ['İşlemde', fmtMoney(earningsWallet.in_transaction_minor, currency)],
        ['Çekilen', fmtMoney(earningsWallet.withdrawn_minor, currency)],
        ['Güncelleme', fmtDateTime(earningsWallet.updated_at)],
      ]),
  );

  sections.push(
    `<h2>Mutabakat (ledger vs cüzdan)</h2>` +
      infoTable([
        ['Ledger kayıt sayısı', fmtNumber(rec.ledger_count)],
        ['Toplam giriş', fmtCoins(rec.total_in)],
        ['Toplam çıkış', fmtCoins(rec.total_out)],
        ['Net (ledger)', fmtCoins(rec.net)],
        ['Cüzdan toplamı', fmtCoins(rec.wallet_total)],
        ['Sapma (drift)', rec.drift === 0 ? 'Yok (0)' : fmtCoins(rec.drift)],
        ['İlk kayıt', fmtDateTime(rec.first_entry_at)],
        ['Son kayıt', fmtDateTime(rec.last_entry_at)],
      ]),
  );

  if (data.breakdown.length > 0) {
    const body = data.breakdown
      .map(
        (row) => `<tr>
          <td class="r">${esc(coinEntry(row.entry_type).label)}</td>
          <td class="num r">${esc(fmtNumber(row.count))}</td>
          <td class="num r">${esc(fmtNumber(row.in_coins))}</td>
          <td class="num r">${esc(fmtNumber(row.out_coins))}</td>
          <td class="num r">${esc(signed(row.net_coins))}</td>
          <td class="r">${esc(fmtDateTime(row.first_at))}</td>
          <td class="r">${esc(fmtDateTime(row.last_at))}</td>
        </tr>`,
      )
      .join('');
    sections.push(
      `<h2>Coin kaynağı dağılımı</h2>` +
        table(['Tür', 'Kayıt', 'Giren', 'Çıkan', 'Net', 'İlk', 'Son'], body),
    );
  }

  if (data.movements.length > 0) {
    const body = data.movements
      .map((row) => {
        const detail = walletMovementDetail(row);
        return `<tr>
          <td class="r">${esc(fmtDateTime(row.created_at))}</td>
          <td class="r">${esc(walletSourceLabel(row.source))}<br><span class="sub">${esc(coinEntry(row.entry_type).label)}${row.coin_kind ? ` · ${esc(row.coin_kind)}` : ''}</span></td>
          <td class="num r ${row.is_income ? 'pos' : 'neg'}">${esc(signed(row.delta))}</td>
          <td class="num r">${esc(fmtNumber(row.balance_before ?? 0))} → ${esc(fmtNumber(row.balance_after ?? 0))}</td>
          <td class="r">${esc(detail || '—')}${
            row.counterparty_username
              ? `<br><span class="peer">${pdfAvatarHtml(images, row.counterparty_avatar_url, {
                  px: 18,
                  name: row.counterparty_username,
                })} <span class="sub">@${esc(row.counterparty_username)}</span></span>`
              : ''
          }</td>
        </tr>`;
      })
      .join('');
    sections.push(
      `<h2>Coin hareketleri (${fmtNumber(data.movements.length)})</h2>` +
        table(['Tarih', 'Kaynak', 'Değişim', 'Bakiye', 'Detay'], body),
    );
  }

  if (data.permissions.earnings && data.earnings.length > 0) {
    const body = data.earnings
      .map(
        (row) => `<tr>
          <td class="r">${esc(fmtDateTime(row.created_at))}</td>
          <td class="r">${esc(coinEntry(row.entry_type).label)}</td>
          <td class="r">${esc(row.status || '—')}</td>
          <td class="num r">${esc(fmtNumber(row.gross_coins ?? 0))}</td>
          <td class="num r">${esc(fmtNumber(row.net_coins ?? 0))}</td>
          <td class="num r">${esc(fmtMoney(row.net_minor ?? 0, row.currency ?? currency))}</td>
          <td class="r">${
            row.peer_username
              ? `${pdfAvatarHtml(images, row.peer_avatar_url, { px: 18, name: row.peer_username })} <span class="sub">@${esc(
                  row.peer_username,
                )}</span>`
              : '—'
          }</td>
        </tr>`,
      )
      .join('');
    sections.push(
      `<h2>Kazanç kayıtları (${fmtNumber(data.earnings.length)})</h2>` +
        table(['Tarih', 'Tür', 'Durum', 'Brüt coin', 'Net coin', 'Net para', 'Karşı taraf'], body),
    );
  }

  if (data.permissions.calls && data.calls.length > 0) {
    const body = data.calls
      .map(
        (row) => `<tr>
          <td class="r">${esc(fmtDateTime(row.created_at))}</td>
          <td class="r">${esc(row.direction === 'incoming' ? 'Gelen' : row.direction === 'outgoing' ? 'Giden' : row.direction || '—')}</td>
          <td class="r">${esc(row.status || '—')}</td>
          <td class="r">${esc(fmtDuration(row.duration_seconds))}</td>
          <td class="num r">${esc(fmtNumber(row.charged_coins ?? 0))}</td>
          <td class="r">${
            row.peer_username
              ? `${pdfAvatarHtml(images, row.peer_avatar_url, { px: 18, name: row.peer_username })} <span class="sub">@${esc(
                  row.peer_username,
                )}</span>`
              : '—'
          }</td>
        </tr>`,
      )
      .join('');
    sections.push(
      `<h2>Görüşme ortakları (${fmtNumber(data.calls.length)})</h2>` +
        table(['Tarih', 'Yön', 'Durum', 'Süre', 'Yansıtılan coin', 'Karşı taraf'], body),
    );
  }

  if (data.gifts.length > 0) {
    const body = data.gifts
      .map(
        (row) => `<tr>
          <td class="r">${esc(fmtDateTime(row.created_at))}</td>
          <td class="r">${esc(row.direction === 'sent' ? 'Gönderilen' : row.direction === 'received' ? 'Alınan' : row.direction || '—')}</td>
          <td class="r">${esc(row.gift_name || '—')}${row.rarity ? ` <span class="sub">(${esc(row.rarity)})</span>` : ''}</td>
          <td class="num r">${esc(fmtNumber(row.quantity ?? 0))}</td>
          <td class="num r">${esc(fmtNumber(row.total_coins ?? 0))}</td>
          <td class="r">${esc(row.peer_username ? `@${row.peer_username}` : row.target || '—')}</td>
        </tr>`,
      )
      .join('');
    sections.push(
      `<h2>Hediye hareketleri (${fmtNumber(data.gifts.length)})</h2>` +
        table(['Tarih', 'Yön', 'Hediye', 'Adet', 'Toplam coin', 'Karşı taraf'], body),
    );
  }

  if (data.withdrawals.length > 0) {
    const body = data.withdrawals
      .map(
        (row) => `<tr>
          <td class="r">${esc(fmtDateTime(row.requested_at))}</td>
          <td class="r">${esc(row.status || '—')}</td>
          <td class="num r">${esc(fmtMoney(row.amount_minor ?? 0, row.currency ?? currency))}</td>
          <td class="r">${esc(row.provider || '—')}</td>
          <td class="r">${esc(row.failure_reason || '—')}</td>
        </tr>`,
      )
      .join('');
    sections.push(
      `<h2>Çekim talepleri (${fmtNumber(data.withdrawals.length)})</h2>` +
        table(['Talep tarihi', 'Durum', 'Tutar', 'Sağlayıcı', 'Red nedeni'], body),
    );
  }

  const filterText =
    data.filters.from || data.filters.to
      ? ` · Aralık: ${data.filters.from ? fmtDateTime(data.filters.from) : '—'} → ${data.filters.to ? fmtDateTime(data.filters.to) : '—'}`
      : '';

  const who = identity.display_name || identity.username || shortId(identity.user_id);
  const headAvatar = pdfAvatarHtml(images, identity.avatar_url, { px: 64, name: who });

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>
    <div class="headrow">
      <div>
        <div class="brand">Sigo Chat</div>
        <h1>Cüzdan Coin Kaynağı Raporu</h1>
        <div class="meta">Oluşturma tarihi: ${esc(fmtDateTime(new Date().toISOString()))} · Veri üretimi: ${esc(fmtDateTime(data.generated_at))}${filterText}</div>
      </div>
      ${headAvatar ? `<div class="headright">${headAvatar}<span class="who">${esc(identity.username ? `@${identity.username}` : shortId(identity.user_id))}</span></div>` : ''}
    </div>
    <div class="summary">Toplam ${esc(fmtCoins(wallet.total_coins))} coin · Satın alınan ${esc(fmtNumber(wallet.purchased_coins))} · Bonus ${esc(fmtNumber(wallet.bonus_coins))} · Harcanan ${esc(fmtNumber(wallet.lifetime_spent_coins))} · Ledger sapması ${esc(rec.drift === 0 ? 'yok' : fmtNumber(rec.drift))}</div>
    ${sections.join('\n')}
    <div class="foot">Bu rapor yalnızca ${esc(identity.username || shortId(identity.user_id))} kullanıcısının coin kaynağı hareketlerini içerir.</div>
  </body></html>`;
}

export async function createWalletCoinsPdf(
  data: WalletProvenanceData,
): Promise<{ uri: string; filename: string; shareText: string }> {
  const subjectUrl = data.identity.avatar_url?.trim() ?? '';
  const images = await resolvePdfImages(
    [
      ...data.movements.map((row) => row.counterparty_avatar_url),
      ...data.earnings.map((row) => row.peer_avatar_url),
      ...data.calls.map((row) => row.peer_avatar_url),
    ],
    22,
  );
  // Başlıktaki avatar daha büyük basılır, ayrı çözülür.
  const subjectImage = await pdfImageDataUrl(subjectUrl, 72);
  if (subjectUrl && subjectImage) images.set(subjectUrl, subjectImage);
  const html = buildHtml(data, images);
  const stamp = dateStamp();
  const identity = data.identity;
  const filename = `sigo-coin-kaynagi-${safeSlug(identity.username || identity.user_id)}-${stamp}.pdf`;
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
  const shareText = [
    `Sigo Chat coin kaynağı raporu: ${identity.display_name || identity.username || shortId(identity.user_id)}`,
    identity.username ? `Kullanıcı adı: @${identity.username}` : '',
    `Toplam coin: ${fmtCoins(data.wallet.total_coins)}`,
    `Satın alınan: ${fmtNumber(data.wallet.purchased_coins)} · Bonus: ${fmtNumber(data.wallet.bonus_coins)}`,
    `Ömür boyu harcanan: ${fmtNumber(data.wallet.lifetime_spent_coins)}`,
    `Kullanılabilir kazanç: ${fmtMoney(data.earnings_wallet.available_minor, data.earnings_wallet.currency ?? 'USD')}`,
    `Hareket sayısı: ${fmtNumber(data.movements.length)}`,
  ]
    .filter(Boolean)
    .join('\n');
  return { uri, filename, shareText };
}

export async function shareWalletCoinsPdf(uri: string, dialogTitle: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
}
