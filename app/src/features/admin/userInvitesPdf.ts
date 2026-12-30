import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { shortId } from './format';
import { pdfAvatarHtml, resolvePdfImages } from './pdfImages';
import {
  INVITE_PDF_COLUMNS,
  type InviteColumnKey,
  type InvitePdfCell,
  type InviterInfo,
  type InviterSummary,
  type UserInviteRow,
  type UserInviteTotals,
  type UserInvitesReport,
} from './userInvitesShared';
import {
  pdfCountry,
  pdfDateTime,
  pdfMinutes,
  pdfMoney,
  pdfNumber,
  pdfTerms,
  type InvitePdfTerms,
  type UserInvitesPdfLang,
} from './userInvitesPdfLocale';

export interface UserInvitesPdfOptions {
  /** PDF'in üretileceği dil (varsayılan: Türkçe). */
  lang?: UserInvitesPdfLang;
  columns: InviteColumnKey[];
  includeSummary: boolean;
  includeInviters: boolean;
  includeAvatars: boolean;
  rows: UserInviteRow[];
  totalCount: number;
  inviters: InviterSummary[];
  totals: UserInviteTotals;
  /** Yapılandırılmış filtreler; verilirse filtre özeti seçilen dilde yazılır. */
  filters?: UserInvitesReport['filters'] | null;
  /** Yapılandırılmış filtre yoksa kullanılacak hazır (Türkçe) filtre özeti. */
  filtersSummary: string;
  adminName: string;
  generatedAt?: string;
}

export interface UserInvitesPdfResult {
  uri: string;
  filename: string;
  shareText: string;
}

const PDF_LIMIT = 1000;

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escLines(value: string | null | undefined): string {
  return esc(value).replace(/\n/g, '<br>');
}

function dateStamp(withTime = false): string {
  const now = new Date();
  const day = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  if (!withTime) return day;
  const time = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  return `${day}-${time}`;
}

function mainFontSize(columnCount: number): number {
  if (columnCount <= 7) return 9;
  if (columnCount <= 10) return 8.2;
  if (columnCount <= 13) return 7.4;
  if (columnCount <= 16) return 6.7;
  if (columnCount <= 19) return 6.1;
  return 5.6;
}

function fill(template: string, values: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{${key}}`).join(value);
  }
  return out;
}

// ---- Dilleştirilmiş hücre içerikleri ---------------------------------------

function localizedName(
  t: InvitePdfTerms,
  first: string | null | undefined,
  last: string | null | undefined,
  username: string | null | undefined,
  fallbackId?: string | null,
): string {
  const full = [first, last]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .trim();
  return full || (username ? `@${username}` : fallbackId ? shortId(fallbackId) : t.words.nameless);
}

function localizedReward(
  t: InvitePdfTerms,
  lang: UserInvitesPdfLang,
  minor: number | null | undefined,
  coins: number | null | undefined,
): string {
  const money = pdfMoney(lang, Number(minor ?? 0));
  const legacy = Number(coins ?? 0);
  return legacy > 0 ? `${money} + ${pdfNumber(lang, legacy)} ${t.words.coin}` : money;
}

function shareWhereLocalized(
  t: InvitePdfTerms,
  lang: UserInvitesPdfLang,
  inviter: InviterInfo | InviterSummary,
): string {
  const lines: string[] = [];
  if (inviter.last_shared_at) {
    const where = [
      inviter.last_share_channel ? (t.channels[inviter.last_share_channel] ?? inviter.last_share_channel) : null,
      inviter.last_share_platform ? (t.platforms[inviter.last_share_platform] ?? inviter.last_share_platform) : null,
      inviter.last_share_country ? pdfCountry(lang, inviter.last_share_country) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    lines.push(`${pdfDateTime(lang, inviter.last_shared_at)} · ${where}`);
  }
  if (inviter.last_click_at) {
    const where = [
      inviter.last_click_platform ? (t.platforms[inviter.last_click_platform] ?? inviter.last_click_platform) : null,
      inviter.last_click_country ? pdfCountry(lang, inviter.last_click_country) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    lines.push(`${t.words.linkClicks}: ${pdfDateTime(lang, inviter.last_click_at)} · ${where}`);
  }
  if (!lines.length) {
    const ownerParts = [
      inviter.platform ? (t.platforms[inviter.platform] ?? inviter.platform) : null,
      inviter.country_code ? `${pdfCountry(lang, inviter.country_code)} (${inviter.country_code})` : null,
      inviter.location_label ? inviter.location_label : null,
    ].filter(Boolean);
    lines.push(
      ownerParts.length
        ? `${t.words.noShareRecord} · ${t.words.noShareRecordOwner}: ${ownerParts.join(' · ')}`
        : t.words.noShareRecord,
    );
  }
  return lines.join('\n');
}

function inviteCellLocalized(
  row: UserInviteRow,
  key: InviteColumnKey,
  t: InvitePdfTerms,
  lang: UserInvitesPdfLang,
): InvitePdfCell {
  const num = (value: number | null | undefined) => pdfNumber(lang, Number(value ?? 0));
  const stateLabel = t.states[row.account_state] ?? row.account_state ?? '—';
  switch (key) {
    case 'invitee':
      return {
        text: `${localizedName(t, row.invitee_first_name, row.invitee_last_name, row.invitee_username, row.invitee_id)}${
          row.invitee_username ? `\n@${row.invitee_username}` : ''
        }`,
        avatar: row.invitee_avatar_url,
      };
    case 'identity': {
      const parts: string[] = [];
      if (row.invitee_email) parts.push(row.invitee_email);
      if (row.invitee_public_id) parts.push(`${t.words.sigoNo}: ${row.invitee_public_id}`);
      parts.push(`ID: ${shortId(row.invitee_id)}`);
      return { text: parts.join('\n') };
    }
    case 'accountState':
      return { text: `${stateLabel}${row.is_active ? ` · ${t.words.stillActive}` : ''}` };
    case 'inviter':
      return {
        text: `${localizedName(t, row.inviter.first_name, row.inviter.last_name, row.inviter.username, row.inviter.id)}${
          row.inviter.username ? `\n@${row.inviter.username}` : ''
        }\n${t.words.code}: ${row.code ?? '—'}`,
        avatar: row.inviter.avatar_url,
      };
    case 'code':
      return { text: row.code ?? '—' };
    case 'invitedAt':
      return { text: pdfDateTime(lang, row.invited_at) };
    case 'registeredAt':
      return { text: pdfDateTime(lang, row.registered_at ?? row.account_created_at) };
    case 'source':
      return { text: row.attribution_source ? (t.sources[row.attribution_source] ?? row.attribution_source) : '—' };
    case 'share':
      return { text: shareWhereLocalized(t, lang, row.inviter) };
    case 'inviteStatus':
      return { text: row.invite_status ? (t.statuses[row.invite_status] ?? row.invite_status) : '—' };
    case 'lastActive':
      return { text: row.last_active_at ? pdfDateTime(lang, row.last_active_at) : t.words.noMovement };
    case 'activeDays':
      return { text: num(row.active_days) };
    case 'appMinutes':
      return { text: `${pdfMinutes(lang, row.app_minutes)}\n${num(row.app_sessions)} ${t.words.sessions}` };
    case 'contacts':
      return { text: num(row.contacts_count) };
    case 'messages':
      return { text: num(row.messages_sent) };
    case 'calls':
      return {
        text: row.calls_total
          ? `${num(row.calls_ended)} ${t.words.completed} / ${num(row.calls_total)} ${t.words.total} · ${pdfMinutes(lang, row.call_minutes)}`
          : t.words.noCalls,
      };
    case 'coins': {
      const parts = [`${t.words.balanceLabel}: ${num(row.coin_balance)}`];
      if (row.bonus_coins) parts.push(`${t.words.bonusLabel}: ${num(row.bonus_coins)}`);
      if (row.purchased_coins) parts.push(`${t.words.purchasedLabel}: ${num(row.purchased_coins)}`);
      return { text: parts.join('\n') };
    }
    case 'purchased':
      return {
        text:
          !row.paid_count && !row.paid_coins && !row.paid_amount_minor
            ? t.words.noPurchase
            : `${num(row.paid_coins)} ${t.words.coin} · ${pdfMoney(lang, row.paid_amount_minor, row.paid_currency || 'USD')} (${num(row.paid_count)} ${t.words.payments})`,
      };
    case 'spent':
      return { text: num(row.spent_coins) };
    case 'reward':
      return { text: localizedReward(t, lang, row.reward_minor, row.reward_coins) };
    case 'deleted': {
      if (!row.deleted && !row.deleted_kind) return { text: '—' };
      const kind = row.deleted_kind ? (t.deletedKinds[row.deleted_kind] ?? row.deleted_kind) : t.deletedKinds.unknown;
      return { text: row.deleted_at ? `${kind} · ${pdfDateTime(lang, row.deleted_at)}` : kind };
    }
    case 'signup': {
      const countryCode = row.signup_country || row.invitee_country_code;
      const parts = [
        countryCode ? `${pdfCountry(lang, countryCode)} (${countryCode})` : null,
        row.signup_city,
        row.signup_channel ? (t.channels[row.signup_channel] ?? row.signup_channel) : null,
        row.signup_platform ? (t.platforms[row.signup_platform] ?? row.signup_platform) : null,
      ].filter(Boolean);
      return { text: parts.length ? parts.join(' · ') : '—' };
    }
    default:
      return { text: '—' };
  }
}

function filtersSummaryLocalized(
  options: UserInvitesPdfOptions,
  t: InvitePdfTerms,
  lang: UserInvitesPdfLang,
): string {
  const f = options.filters;
  if (!f) return options.filtersSummary;
  const parts: string[] = [];
  if (f.search) parts.push(`${t.filters.search}: ${f.search}`);
  if (f.state) parts.push(`${t.filters.accountState}: ${t.filters[f.state as 'active' | 'suspended' | 'deleted'] ?? t.states[f.state] ?? f.state}`);
  if (f.source) parts.push(`${t.filters.source}: ${t.sources[f.source] ?? f.source}`);
  if (f.from || f.to) {
    parts.push(`${t.filters.invitedDate}: ${f.from ?? t.filters.from} – ${f.to ?? t.filters.today}`);
  }
  parts.push(`${t.filters.timezone}: Europe/Istanbul`);
  void lang;
  return parts.join(' · ');
}

function summaryRowsLocalized(
  totals: UserInviteTotals,
  t: InvitePdfTerms,
  lang: UserInvitesPdfLang,
): { label: string; value: string }[] {
  const n = (value: number | null | undefined) => pdfNumber(lang, Number(value ?? 0));
  const coins = (value: number | null | undefined) => `${n(value)} ${t.words.coin}`;
  return [
    { label: t.summary.totalInvitees, value: n(totals.invites) },
    { label: t.summary.inviters, value: n(totals.inviters) },
    { label: t.summary.active, value: n(totals.active) },
    { label: t.summary.suspended, value: n(totals.suspended) },
    { label: t.summary.deleted, value: n(totals.deleted) },
    { label: t.summary.totalTime, value: pdfMinutes(lang, totals.total_minutes) },
    { label: t.summary.totalActiveDays, value: n(totals.total_active_days) },
    { label: t.summary.messages, value: n(totals.total_messages) },
    { label: t.summary.calls, value: n(totals.total_calls) },
    { label: t.summary.contacts, value: n(totals.total_contacts) },
    { label: t.summary.balanceCoins, value: coins(totals.total_balance_coins) },
    { label: t.summary.purchasedCoins, value: coins(totals.total_purchased_coins) },
    { label: t.summary.bonusCoins, value: coins(totals.total_bonus_coins) },
    { label: t.summary.spentCoins, value: coins(totals.total_spent_coins) },
    { label: t.summary.paidAmount, value: pdfMoney(lang, totals.total_paid_amount_minor, 'USD') },
    { label: t.summary.rewardDistributed, value: localizedReward(t, lang, totals.total_reward_minor, totals.total_reward_coins) },
  ];
}

function mainCellHtml(
  cell: InvitePdfCell,
  images: Map<string, string>,
  options: { includeAvatars: boolean; avatarPx: number },
): string {
  const text = escLines(cell.text);
  const avatarUrl = cell.avatar?.trim();
  if (!options.includeAvatars || !avatarUrl) return text;
  const avatar = pdfAvatarHtml(images, avatarUrl, {
    px: options.avatarPx,
    name: cell.text.split('\n')[0],
  });
  if (!avatar) return text;
  return `<div class="person">${avatar}<div class="ptext">${text}</div></div>`;
}

/** Davet edenler özeti tablosunun hücreleri (dilleştirilmiş düz metin). */
function inviterRowCells(inviter: InviterSummary, t: InvitePdfTerms, lang: UserInvitesPdfLang): InvitePdfCell[] {
  const num = (value: number | null | undefined) => pdfNumber(lang, Number(value ?? 0));
  const name = `${localizedName(t, inviter.first_name, inviter.last_name, inviter.username, inviter.inviter_id)}${
    inviter.username ? `\n@${inviter.username}` : ''
  }`;
  const paidLine = inviter.paid_amount_minor
    ? `\n${pdfMoney(lang, inviter.paid_amount_minor, 'USD')} ${t.words.payments}`
    : '';
  return [
    { text: name, avatar: inviter.avatar_url },
    { text: inviter.code ?? '—' },
    { text: pdfDateTime(lang, inviter.code_created_at) },
    { text: shareWhereLocalized(t, lang, inviter) },
    {
      text: `${num(inviter.invited)} ${t.words.invites}\n${num(inviter.active)} ${t.words.active} · ${num(inviter.suspended)} ${t.words.suspended}\n${num(inviter.deleted)} ${t.words.deleted}`,
    },
    {
      text: `${pdfMinutes(lang, inviter.minutes)}\n${num(inviter.messages_sent)} ${t.words.messages}\n${num(inviter.contacts)} ${t.words.accounts}`,
    },
    {
      text: `${num(inviter.balance_coins)} ${t.words.balance}\n${num(inviter.purchased_coins)} ${t.words.purchased} · ${num(inviter.bonus_coins)} ${t.words.bonus}\n${num(inviter.spent_coins)} ${t.words.spent}`,
    },
    {
      text: `${localizedReward(t, lang, inviter.reward_minor, inviter.reward_coins)}\n${num(inviter.paid_coins)} ${t.words.bought}${paidLine}`,
    },
  ];
}

const INVITER_COL_WIDTHS: string[] = ['18%', '6.5%', '8%', '22.5%', '9%', '12%', '12%', '12%'];

export function buildUserInvitesPdfHtml(
  options: UserInvitesPdfOptions,
  images: Map<string, string>,
): string {
  const lang: UserInvitesPdfLang = options.lang ?? 'tr';
  const t = pdfTerms(lang);
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const selected = new Set(options.columns);
  const columns = INVITE_PDF_COLUMNS.filter((column) => selected.has(column.key));
  if (columns.length === 0) {
    throw new Error(t.errors.noColumns);
  }

  const parts: string[] = [];
  const num = (value: number | null | undefined) => pdfNumber(lang, Number(value ?? 0));

  parts.push(`
    <div class="brand">SigoChat <span class="brand-sub">${esc(t.brandSub)}</span></div>
    <h1>${esc(t.title)}</h1>
    <div class="subtitle">${esc(t.subtitle)}</div>
    <div class="meta">${esc(t.created)}: ${esc(pdfDateTime(lang, generatedAt))} &nbsp;·&nbsp; ${esc(t.byAdmin)}: ${esc(options.adminName)}</div>
    <div class="summary">${esc(filtersSummaryLocalized(options, t, lang))}</div>
  `);

  if (options.includeSummary) {
    const summaryRows = summaryRowsLocalized(options.totals, t, lang);
    const cards = summaryRows
      .map(
        (item) =>
          `<div class="sum-card"><div class="sum-inner"><div class="k">${esc(item.label)}</div><div class="v">${esc(item.value)}</div></div></div>`,
      )
      .join('');
    parts.push(`<h2>${esc(t.summaryTitle)}</h2><div class="sum-grid">${cards}</div>`);
  }

  // ---- Davet edilenler tablosu
  const fontSize = mainFontSize(columns.length);
  const headerFontSize = Math.max(5.2, fontSize - 0.4);
  const avatarPx = columns.length <= 12 ? 15 : 12;
  const totalWeight = columns.reduce((sum, column) => sum + column.weight, 0);
  const colgroup = columns
    .map((column) => `<col style="width:${((column.weight / totalWeight) * 100).toFixed(2)}%" />`)
    .join('');
  const head = columns.map((column) => `<th>${esc(t.cols[column.key])}</th>`).join('');

  parts.push(
    `<h2>${esc(t.inviteesHeading)} (${esc(num(options.rows.length))} / ${esc(num(options.totalCount))} ${esc(t.people)})</h2>`,
  );
  if (options.totalCount > options.rows.length) {
    parts.push(
      `<div class="note">${esc(fill(t.truncated, { rows: num(options.rows.length), total: num(options.totalCount) }))}</div>`,
    );
  }

  if (options.rows.length === 0) {
    parts.push(`<div class="empty">${esc(t.emptyRows)}</div>`);
  } else {
    const body = options.rows
      .map((row) => {
        const cells = columns
          .map(
            (column) =>
              `<td>${mainCellHtml(inviteCellLocalized(row, column.key, t, lang), images, {
                includeAvatars: options.includeAvatars,
                avatarPx,
              })}</td>`,
          )
          .join('');
        return `<tr>${cells}</tr>`;
      })
      .join('');
    parts.push(`
      <table class="main-table" style="font-size:${fontSize}px">
        <colgroup>${colgroup}</colgroup>
        <thead><tr>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    `);
  }

  // ---- Davet edenler özeti
  if (options.includeInviters) {
    parts.push(`<h2>${esc(t.invitersHeading)} (${esc(num(options.inviters.length))} ${esc(t.people)})</h2>`);
    if (options.inviters.length === 0) {
      parts.push(`<div class="empty">${esc(t.emptyInviters)}</div>`);
    } else {
      const invHead = t.inviterCols.map((label) => `<th>${esc(label)}</th>`).join('');
      const invCols = INVITER_COL_WIDTHS.map((width) => `<col style="width:${width}" />`).join('');
      const invBody = options.inviters
        .map((inviter) => {
          const cells = inviterRowCells(inviter, t, lang)
            .map(
              (cell) =>
                `<td>${mainCellHtml(cell, images, {
                  includeAvatars: options.includeAvatars,
                  avatarPx: 14,
                })}</td>`,
            )
            .join('');
          return `<tr>${cells}</tr>`;
        })
        .join('');
      parts.push(`
        <table class="main-table inviter-table">
          <colgroup>${invCols}</colgroup>
          <thead><tr>${invHead}</tr></thead>
          <tbody>${invBody}</tbody>
        </table>
      `);
    }
  }

  const noteHtml = t.notes.map((note) => `<div class="note-line">• ${esc(note)}</div>`).join('');
  const footText = fill(t.footerTemplate, { title: t.title, admin: options.adminName });
  parts.push(`<h2 class="notes-title">${esc(t.notesTitle)}</h2>${noteHtml}<div class="foot">${esc(footText)}</div>`);

  const direction = t.rtl ? 'rtl' : 'ltr';
  const align = t.rtl ? 'right' : 'left';
  return `<!doctype html><html lang="${t.htmlLang}" dir="${direction}"><head><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 14px; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #241a33; margin: 0; direction: ${direction}; }
    .brand { color: #5b45e0; font-size: 17px; font-weight: 800; }
    .brand-sub { color: #6b7280; font-size: 9px; font-weight: 500; margin-left: 4px; }
    h1 { font-size: 15px; margin: 3px 0 2px; color: #2f235f; }
    .subtitle { font-size: 9px; color: #4b5563; margin-bottom: 2px; }
    .meta { font-size: 9px; color: #1f2333; margin-bottom: 6px; }
    .summary { background: #f5f3ff; border: 1px solid #dcd7f5; border-radius: 6px; padding: 6px 9px; font-size: 8.5px; color: #374151; margin-bottom: 8px; }
    h2 { font-size: 11.5px; color: #2f235f; margin: 8px 0 4px; }
    .notes-title { margin-top: 10px; }
    .sum-grid { display: flex; flex-wrap: wrap; margin: 0 -3px; }
    .sum-card { width: 25%; box-sizing: border-box; padding: 3px; }
    .sum-inner { background: #f4f2fc; border-radius: 5px; padding: 4px 6px; }
    .sum-inner .k { font-size: 7.5px; color: #6b7280; }
    .sum-inner .v { font-size: 11px; font-weight: 800; color: #1f2333; margin-top: 1px; }
    .note { font-size: 8px; color: #6b7280; margin-bottom: 3px; }
    .empty { font-size: 9px; color: #6b7280; margin: 4px 0 8px; }
    table.main-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4px; }
    table.main-table th { background: #33256b; color: #ffffff; font-size: ${headerFontSize}px; font-weight: 700; text-align: ${align}; padding: 4px 3px; border-bottom: 1px solid #cfc7ef; vertical-align: bottom; word-wrap: break-word; }
    table.main-table td { padding: 3px 3px; border-bottom: 1px solid #e3ddf5; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; line-height: 1.25; }
    table.main-table tbody tr:nth-child(even) td { background: #faf9fe; }
    .inviter-table { font-size: 7px; }
    .inviter-table th { font-size: 7px; }
    .person { display: flex; align-items: flex-start; gap: 4px; }
    .person .ptext { flex: 1; min-width: 0; }
    .pdf-avatar { flex: 0 0 auto; margin-top: 1px; }
    .note-line { font-size: 7.5px; color: #4b5563; margin-bottom: 1.5px; }
    .foot { margin-top: 8px; color: #9ca3af; font-size: 7.5px; text-align: center; }
  </style></head><body>${parts.join('')}</body></html>`;
}

const FILENAME_SLUGS: Record<UserInvitesPdfLang, string> = {
  tr: 'kullanici-davetleri',
  en: 'user-invitations',
  es: 'invitaciones-usuarios',
  de: 'nutzereinladungen',
  fr: 'invitations-utilisateurs',
  pt: 'convites-usuarios',
  ru: 'priglasheniya-polzovatelej',
  ar: 'invitations-users',
};

export async function createUserInvitesPdf(options: UserInvitesPdfOptions): Promise<UserInvitesPdfResult> {
  const lang: UserInvitesPdfLang = options.lang ?? 'tr';
  const t = pdfTerms(lang);
  const selected = new Set(options.columns);
  if (INVITE_PDF_COLUMNS.filter((column) => selected.has(column.key)).length === 0) {
    throw new Error(t.errors.noColumns);
  }

  // Avatarlar: seçili sütunlarda ve davet edenler tablosunda kullanılanlar.
  const avatarUrls: string[] = [];
  if (options.includeAvatars) {
    const needInviteeAvatar = selected.has('invitee');
    const needInviterAvatar = selected.has('inviter');
    for (const row of options.rows) {
      if (needInviteeAvatar && row.invitee_avatar_url) avatarUrls.push(row.invitee_avatar_url);
      if (needInviterAvatar && row.inviter.avatar_url) avatarUrls.push(row.inviter.avatar_url);
    }
    if (options.includeInviters) {
      for (const inviter of options.inviters) {
        if (inviter.avatar_url) avatarUrls.push(inviter.avatar_url);
      }
    }
  }
  const images = options.includeAvatars ? await resolvePdfImages(avatarUrls, 24) : new Map<string, string>();

  const html = buildUserInvitesPdfHtml(options, images);
  const filename = `sigo-${FILENAME_SLUGS[lang] ?? FILENAME_SLUGS.tr}-${dateStamp(true)}.pdf`;
  const result = await Print.printToFileAsync({ html, base64: true, width: 842, height: 595 });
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

  const num = (value: number | null | undefined) => pdfNumber(lang, Number(value ?? 0));
  const unseen = options.totalCount - options.rows.length;
  const shareText = [
    t.share.title,
    `${t.share.totalInvitees}: ${num(options.totals.invites)} · ${t.share.active}: ${num(options.totals.active)} · ${t.share.suspended}: ${num(options.totals.suspended)} · ${t.share.deleted}: ${num(options.totals.deleted)}`,
    `${t.share.totalTime}: ${pdfMinutes(lang, options.totals.total_minutes)} · ${t.share.messages}: ${num(options.totals.total_messages)} · ${t.share.contacts}: ${num(options.totals.total_contacts)}`,
    unseen > 0
      ? fill(t.share.truncatedNote, { rows: num(options.rows.length), total: num(options.totalCount) })
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  return { uri, filename, shareText };
}

export async function shareUserInvitesPdf(
  uri: string,
  dialogTitle: string,
  lang: UserInvitesPdfLang = 'tr',
): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error(pdfTerms(lang).errors.noSharing);
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
}

export { PDF_LIMIT as USER_INVITES_PDF_LIMIT };
