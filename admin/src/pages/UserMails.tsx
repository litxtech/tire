import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Segmented,
  Stat,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { countryLabel, languageLabel, roleLabel } from '../lib/labels';
import { formatDateTime, formatNumber, relativeTime, shortId } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import type { BadgeTone } from '../components/ui';
import { buildContactsPdf, canSharePdfFile, downloadPdfBlob, sharePdfFile } from './userMailsPdf';

interface MailContact {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  email: string | null;
  email_confirmed_at: string | null;
  phone: string | null;
  phone_confirmed_at: string | null;
  avatar_url: string | null;
  country_code: string | null;
  language: string | null;
  status: string | null;
  created_at: string;
  last_login_at: string | null;
  login_count: number;
  logins_today: number;
  online: boolean;
  last_seen_at: string | null;
  admin_role: string | null;
  client_platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  client_last_seen_at: string | null;
}

interface PlatformSummary {
  users: number;
  active_today: number;
  active_24h: number;
  logins_today: number;
  total_logins: number;
}

interface ContactSummary {
  total_users: number;
  with_email: number;
  with_phone: number;
  signed_in: number;
  active_24h: number;
  active_today?: number;
  logins_today?: number;
  total_logins: number;
  platforms?: Record<string, PlatformSummary>;
}

interface ContactListResponse {
  total: number;
  limit: number;
  offset: number;
  rows: MailContact[];
  summary: ContactSummary;
}

interface OutboxRow {
  id: string;
  batch_id: string;
  user_id: string | null;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  status: 'queued' | 'sending' | 'sent' | 'failed';
  attempts: number;
  error: string | null;
  provider_message_id: string | null;
  created_by: string | null;
  created_by_username: string | null;
  created_at: string;
  scheduled_at: string | null;
  sent_at: string | null;
}

interface OutboxSummary {
  total: number;
  queued: number;
  scheduled: number;
  sending: number;
  sent: number;
  failed: number;
}

interface OutboxResponse {
  total: number;
  limit: number;
  offset: number;
  rows: OutboxRow[];
  summary: OutboxSummary;
}

type Tab = 'directory' | 'history';
type OutboxFilter = '' | 'queued' | 'scheduled' | 'sending' | 'sent' | 'failed';
type SendMode = 'now' | 'scheduled';
type PlatformFilter = '' | 'ios' | 'android' | 'web' | 'unknown';

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
  other: 'Diğer',
  unknown: 'Bilinmiyor',
};

function platformLabel(platform: string | null | undefined): string {
  if (!platform) return 'Bilinmiyor';
  return PLATFORM_LABELS[platform] ?? platform;
}

function platformShort(contact: MailContact): string {
  const label = platformLabel(contact.client_platform);
  if (!contact.client_platform) return 'Platform yok';
  if (contact.client_platform === 'web') {
    if (contact.os_name && contact.os_name !== 'web') {
      return `${label} · ${contact.os_name}`;
    }
    if (contact.browser) return `${label} · ${contact.browser}`;
    return label;
  }
  if (contact.os_name && contact.os_version) return `${label} ${contact.os_version}`;
  if (contact.os_name && contact.os_name !== label) return `${label} · ${contact.os_name}`;
  return label;
}

function osText(contact: MailContact): string {
  if (!contact.os_name && !contact.os_version) return '—';
  return [contact.os_name, contact.os_version].filter(Boolean).join(' ');
}

const CONTACT_LIMIT_OPTIONS = [25, 50, 100, 250, 500];
const DEFAULT_CONTACT_LIMIT = 25;
const ALL_FETCH_PAGE_SIZE = 500;
const OUTBOX_LIMIT = 25;
const SUBJECT_MAX = 200;
const BODY_MAX = 20000;
const MAX_FLUSH_ROUNDS = 40;

const OUTBOX_LABELS: Record<OutboxRow['status'], { label: string; tone: BadgeTone }> = {
  queued: { label: 'Kuyrukta', tone: 'amber' },
  sending: { label: 'Gönderiliyor', tone: 'blue' },
  sent: { label: 'Gönderildi', tone: 'green' },
  failed: { label: 'Başarısız', tone: 'red' },
};
const SCHEDULED_BADGE: { label: string; tone: BadgeTone } = { label: 'Zamanlandı', tone: 'violet' };
const SCHEDULE_MIN_LEAD_MS = 60_000;
const SCHEDULE_MAX_LEAD_MS = 366 * 86400e3;

function toLocalDateTimeInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function scheduleInOneHour(): string {
  const date = new Date(Date.now() + 3600e3);
  date.setSeconds(0, 0);
  return toLocalDateTimeInput(date);
}

function scheduleTomorrowTen(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  return toLocalDateTimeInput(date);
}

function scheduleInThreeDays(): string {
  const date = new Date(Date.now() + 3 * 86400e3);
  date.setSeconds(0, 0);
  return toLocalDateTimeInput(date);
}

function isFutureScheduledRow(row: OutboxRow): boolean {
  if (row.status !== 'queued' || !row.scheduled_at) return false;
  const time = new Date(row.scheduled_at).getTime();
  return !Number.isNaN(time) && time > Date.now();
}

function contactName(contact: MailContact): string {
  const full = (contact.full_name || '').trim();
  if (full) return full;
  if (contact.username) return contact.username;
  if (contact.email) return contact.email;
  return 'İsimsiz kullanıcı';
}

function contactInitials(contact: MailContact): string {
  const name = contactName(contact);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toLocaleUpperCase('tr-TR');
  }
  return name.slice(0, 2).toLocaleUpperCase('tr-TR');
}

function statusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  const map: Record<string, string> = {
    active: 'Aktif',
    suspended: 'Askıda',
    banned: 'Banlı',
    deleted: 'Silinmiş',
    pending: 'Beklemede',
  };
  return map[status] ?? status;
}

function statusTone(status: string | null | undefined): BadgeTone {
  if (status === 'active') return 'green';
  if (status === 'suspended' || status === 'pending') return 'amber';
  if (status === 'banned' || status === 'deleted') return 'red';
  return 'gray';
}

type RecencyGroupKey = 'today' | 'week' | 'month' | 'older' | 'never';

const RECENCY_LABELS: Record<RecencyGroupKey, string> = {
  today: 'Bugün',
  week: 'Bu hafta',
  month: 'Bu ay',
  older: 'Daha önce',
  never: 'Hiç giriş yapmadı',
};

function recencyGroup(iso: string | null): RecencyGroupKey {
  if (!iso) return 'never';
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return 'never';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (time >= startOfToday) return 'today';
  const diff = Date.now() - time;
  if (diff < 7 * 86400e3) return 'week';
  if (diff < 30 * 86400e3) return 'month';
  return 'older';
}

function groupContacts(rows: MailContact[]): { key: RecencyGroupKey; rows: MailContact[] }[] {
  const groups: { key: RecencyGroupKey; rows: MailContact[] }[] = [];
  for (const row of rows) {
    const key = recencyGroup(row.last_login_at);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

export function UserMails() {
  const { hasPermission } = useAuth();
  const canSend = hasPermission('users.mail.send');

  const [urlTab, setUrlTab] = useTabParam<Tab>(['directory', 'history'], 'directory');
  const tab: Tab = !canSend && urlTab === 'history' ? 'directory' : urlTab;
  const setTab = (next: Tab) => setUrlTab(next);
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('');
  const [contactLimit, setContactLimit] = useState(DEFAULT_CONTACT_LIMIT);
  const [offset, setOffset] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, MailContact>>({});
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);

  const [outboxStatus, setOutboxStatus] = useState<OutboxFilter>('');
  const [outboxOffset, setOutboxOffset] = useState(0);

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeAll, setComposeAll] = useState(false);
  const [composeRecipients, setComposeRecipients] = useState<MailContact[]>([]);
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [sendMode, setSendMode] = useState<SendMode>('now');
  const [scheduledAt, setScheduledAt] = useState(scheduleInOneHour);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendProgress, setSendProgress] = useState('');
  const [sendResult, setSendResult] = useState<{
    queued: number;
    skipped: number;
    sent: number;
    failed: number;
    scheduledAt?: string | null;
  } | null>(null);
  const [flushingQueue, setFlushingQueue] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warning' | 'danger'; title?: string; text: string } | null>(null);

  const debouncedSearch = useDebouncedValue(search);

  const contactsQuery = useAsync<ContactListResponse>(
    () =>
      rpc('admin_list_user_mail_contacts', {
        p_search: debouncedSearch || null,
        p_limit: contactLimit,
        p_offset: offset,
        p_platform: platformFilter || null,
      }),
    [debouncedSearch, platformFilter, contactLimit, offset],
  );

  const outboxQuery = useAsync<OutboxResponse>(
    () => {
      if (!canSend) {
        return Promise.resolve({
          total: 0,
          limit: OUTBOX_LIMIT,
          offset: 0,
          rows: [],
          summary: { total: 0, queued: 0, scheduled: 0, sending: 0, sent: 0, failed: 0 },
        });
      }
      return rpc('admin_list_user_email_outbox', {
        p_status: outboxStatus || null,
        p_limit: OUTBOX_LIMIT,
        p_offset: outboxOffset,
      });
    },
    [canSend, outboxStatus, outboxOffset],
  );

  // Arama veya sayfa değişince seçim sayfada kalmasın diye sadece sayfa
  // değişiminde genişletilmiş satırı kapat.
  useEffect(() => {
    setExpandedId(null);
  }, [debouncedSearch, platformFilter, contactLimit, offset]);

  const contacts = contactsQuery.data?.rows ?? [];
  const summary = contactsQuery.data?.summary;
  const selectedIds = useMemo(() => Object.keys(selected), [selected]);
  const selectedCount = selectedIds.length;
  const pageSelectable = useMemo(
    () => contacts.filter((contact) => contact.email && contact.email.trim().length > 0),
    [contacts],
  );
  const allPageSelected =
    pageSelectable.length > 0 && pageSelectable.every((contact) => Boolean(selected[contact.id]));
  const grouped = useMemo(() => groupContacts(contacts), [contacts]);
  const platformStats = summary?.platforms;
  const platformTabs: { value: PlatformFilter; label: string; count: number }[] = [
    { value: '', label: 'Tümü', count: summary?.total_users ?? contactsQuery.data?.total ?? 0 },
    { value: 'android', label: 'Android', count: platformStats?.android?.users ?? 0 },
    { value: 'ios', label: 'iOS', count: platformStats?.ios?.users ?? 0 },
    { value: 'web', label: 'Web', count: platformStats?.web?.users ?? 0 },
    { value: 'unknown', label: 'Bilinmiyor', count: platformStats?.unknown?.users ?? 0 },
  ];
  const activePlatformStat = platformFilter ? platformStats?.[platformFilter] : null;

  function changePlatformFilter(next: PlatformFilter) {
    setPlatformFilter(next);
    setOffset(0);
    setExpandedId(null);
  }

  function toggleSelected(contact: MailContact) {
    if (!canSend) return;
    setSelected((prev) => {
      const next = { ...prev };
      if (next[contact.id]) delete next[contact.id];
      else next[contact.id] = contact;
      return next;
    });
  }

  function togglePageSelection() {
    if (!canSend) return;
    setSelected((prev) => {
      const next = { ...prev };
      if (allPageSelected) {
        for (const contact of pageSelectable) delete next[contact.id];
      } else {
        for (const contact of pageSelectable) next[contact.id] = contact;
      }
      return next;
    });
  }

  function clearSelection() {
    setSelected({});
  }

  function openCompose(recipients: MailContact[]) {
    if (!canSend) return;
    const withEmail = recipients.filter((contact) => contact.email && contact.email.trim().length > 0);
    if (withEmail.length === 0) {
      setNotice({
        tone: 'warning',
        title: 'Alıcı yok',
        text: 'Seçilen kullanıcıların geçerli bir e-posta adresi bulunmuyor.',
      });
      return;
    }
    setComposeAll(false);
    setComposeRecipients(withEmail);
    setSubject('');
    setBodyText('');
    setSendMode('now');
    setScheduledAt(scheduleInOneHour());
    setFormError(null);
    setSendResult(null);
    setSendProgress('');
    setNotice(null);
    setComposeOpen(true);
  }

  function openComposeAll() {
    if (!canSend) return;
    const withEmail = summary?.with_email ?? 0;
    if (withEmail <= 0) {
      setNotice({
        tone: 'warning',
        title: 'Alıcı yok',
        text: 'Geçerli e-posta adresine sahip kullanıcı bulunmuyor.',
      });
      return;
    }
    setComposeAll(true);
    setComposeRecipients([]);
    setSubject('');
    setBodyText('');
    setSendMode('now');
    setScheduledAt(scheduleInOneHour());
    setFormError(null);
    setSendResult(null);
    setSendProgress('');
    setNotice(null);
    setComposeOpen(true);
  }

  async function fetchAllContacts(): Promise<MailContact[]> {
    const rows: MailContact[] = [];
    let nextOffset = 0;
    for (let guard = 0; guard < 100; guard += 1) {
      const page = await rpc<ContactListResponse>('admin_list_user_mail_contacts', {
        p_search: debouncedSearch || null,
        p_limit: ALL_FETCH_PAGE_SIZE,
        p_offset: nextOffset,
        p_platform: platformFilter || null,
      });
      rows.push(...page.rows);
      nextOffset += page.rows.length;
      if (page.rows.length === 0 || rows.length >= page.total) break;
    }
    return rows;
  }

  async function handleExportPdf(mode: 'all' | 'single', share: boolean, contact?: MailContact) {
    if (pdfBusy) return;
    const key = `${share ? 'wa' : 'pdf'}:${mode}${contact ? `:${contact.id}` : ''}`;
    setPdfBusy(key);
    setNotice(null);
    let preWin: Window | null = null;
    if (share && !canSharePdfFile()) {
      preWin = window.open('about:blank', '_blank');
    }
    try {
      const rows = mode === 'single' && contact ? [contact] : await fetchAllContacts();
      if (rows.length === 0) {
        if (preWin && !preWin.closed) preWin.close();
        setNotice({
          tone: 'warning',
          title: 'PDF oluşturulamadı',
          text: debouncedSearch
            ? 'Arama kriterine uyan kullanıcı yok.'
            : 'Henüz kayıtlı kullanıcı yok.',
        });
        return;
      }
      const payload = await buildContactsPdf(rows, {
        mode: mode === 'single' ? 'single' : 'all',
        generatedBy: 'Sigo Yönetim',
      });
      if (!share) {
        downloadPdfBlob(payload.blob, payload.filename);
        setNotice({
          tone: 'info',
          title: 'PDF oluşturuldu',
          text: `${payload.filename} indirildi (${formatNumber(rows.length)} kişi).`,
        });
      } else {
        const result = await sharePdfFile(payload);
        if (result === 'shared') {
          if (preWin && !preWin.closed) preWin.close();
          setNotice({
            tone: 'info',
            title: 'WhatsApp paylaşımı',
            text: 'PDF paylaşım menüsü açıldı; WhatsApp seçilebilir.',
          });
        } else {
          const waUrl = `https://wa.me/?text=${encodeURIComponent(
            `${payload.shareText}\n\nPDF dosyası (${payload.filename}) indirildi; WhatsApp'ta dosya olarak ekleyebilirsiniz.`,
          )}`;
          if (preWin && !preWin.closed) preWin.location.href = waUrl;
          else window.open(waUrl, '_blank', 'noopener,noreferrer');
          setNotice({
            tone: 'info',
            title: 'WhatsApp paylaşımı',
            text: `${payload.filename} indirildi ve WhatsApp paylaşım penceresi açıldı.`,
          });
        }
      }
    } catch (error) {
      if (preWin && !preWin.closed) preWin.close();
      if ((error as { name?: string })?.name === 'AbortError') return;
      setNotice({
        tone: 'danger',
        title: 'PDF oluşturulamadı',
        text: error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.',
      });
    } finally {
      setPdfBusy(null);
    }
  }

  async function flushQueue() {
    let totalSent = 0;
    let totalFailed = 0;
    let processedAny = false;
    for (let round = 0; round < MAX_FLUSH_ROUNDS; round += 1) {
      const { data, error } = await supabase.functions.invoke<{
        sent?: number;
        failed?: number;
        processed?: number;
        total?: number;
      }>('send-user-email', { body: { action: 'flush' } });
      if (error) {
        let message = error.message || 'E-posta gönderim servisine ulaşılamadı.';
        const context = (error as { context?: { body?: unknown } }).context;
        const bodyError =
          context?.body && typeof context.body === 'object' && 'error' in context.body
            ? String((context.body as { error?: unknown }).error ?? '')
            : '';
        if (bodyError) message = bodyError;
        if (/forbidden/i.test(message)) message = 'forbidden';
        if (/Failed to send a request|Failed to fetch|NetworkError/i.test(message)) {
          message = 'E-posta gönderim servisine ulaşılamadı (send-user-email dağıtılmış ve aktif mi?).';
        }
        throw new Error(message);
      }
      const processed = Number(data?.processed ?? ((data?.sent ?? 0) + (data?.failed ?? 0)));
      totalSent += Number(data?.sent ?? 0);
      totalFailed += Number(data?.failed ?? 0);
      if (processed > 0) processedAny = true;
      if (processed === 0) break;
    }
    return { sent: totalSent, failed: totalFailed, processedAny };
  }

  async function handleSend() {
    const trimmedSubject = subject.trim();
    const trimmedBody = bodyText.trim();
    if (!composeAll && composeRecipients.length === 0) {
      setFormError('Geçerli alıcı seçilmedi.');
      return;
    }
    if (!trimmedSubject) {
      setFormError('Konu boş olamaz.');
      return;
    }
    if (trimmedSubject.length > SUBJECT_MAX) {
      setFormError(`Konu en fazla ${SUBJECT_MAX} karakter olabilir.`);
      return;
    }
    if (!trimmedBody) {
      setFormError('Mesaj gövdesi boş olamaz.');
      return;
    }
    if (trimmedBody.length > BODY_MAX) {
      setFormError(`Mesaj en fazla ${BODY_MAX} karakter olabilir.`);
      return;
    }

    let scheduledIso: string | null = null;
    if (sendMode === 'scheduled') {
      if (!scheduledAt) {
        setFormError('Gönderim tarihi ve saati seçin.');
        return;
      }
      const date = new Date(scheduledAt);
      const time = date.getTime();
      if (Number.isNaN(time)) {
        setFormError('Geçerli bir tarih ve saat seçin.');
        return;
      }
      if (time <= Date.now() + SCHEDULE_MIN_LEAD_MS) {
        setFormError('Zamanlanmış gönderim en az 1 dakika sonrası için seçilmelidir.');
        return;
      }
      if (time > Date.now() + SCHEDULE_MAX_LEAD_MS) {
        setFormError('Zamanlanmış gönderim en fazla 1 yıl sonrası için seçilebilir.');
        return;
      }
      scheduledIso = date.toISOString();
    }

    setFormError(null);
    setSendResult(null);
    setSending(true);
    setSendProgress(
      sendMode === 'scheduled' ? 'Zamanlanmış gönderim kaydediliyor…' : 'Alıcılar kuyruğa alınıyor…',
    );
    try {
      const queuedResult = composeAll
        ? await rpc<{ batch_id: string; queued: number; skipped: number; scheduled_at?: string | null }>(
            'admin_queue_all_user_emails',
            {
              p_subject: trimmedSubject,
              p_body_text: trimmedBody,
              p_body_html: null,
              p_scheduled_at: scheduledIso,
            },
          )
        : await rpc<{ batch_id: string; queued: number; skipped: number; scheduled_at?: string | null }>(
            'admin_queue_user_email',
            {
              p_user_ids: composeRecipients.map((contact) => contact.id),
              p_subject: trimmedSubject,
              p_body_text: trimmedBody,
              p_body_html: null,
              p_scheduled_at: scheduledIso,
            },
          );

      if (scheduledIso) {
        setSendResult({
          queued: queuedResult.queued,
          skipped: queuedResult.skipped,
          sent: 0,
          failed: 0,
          scheduledAt: scheduledIso,
        });
        setNotice({
          tone: 'info',
          title: 'E-posta zamanlandı',
          text: `${queuedResult.queued} e-posta ${formatDateTime(scheduledIso)} tarihinde otomatik olarak gönderilecek${queuedResult.skipped > 0 ? `, ${queuedResult.skipped} kişi atlandı` : ''}.`,
        });
        clearSelection();
        contactsQuery.reload();
        outboxQuery.reload();
        return;
      }

      setSendProgress(`${queuedResult.queued} e-posta kuyruğa alındı, gönderim başlatılıyor…`);
      const flushResult = await flushQueue();
      setSendResult({
        queued: queuedResult.queued,
        skipped: queuedResult.skipped,
        sent: flushResult.sent,
        failed: flushResult.failed,
        scheduledAt: null,
      });
      setNotice({
        tone: flushResult.failed > 0 ? 'warning' : 'info',
        title: 'E-posta gönderimi',
        text:
          flushResult.failed > 0
            ? `${flushResult.sent} e-posta gönderildi, ${flushResult.failed} tanesi başarısız oldu. Başarısız kayıtları Gönderim Geçmişi sekmesinden tekrar deneyebilirsiniz.`
            : `${flushResult.sent} e-posta başarıyla gönderildi.`,
      });
      clearSelection();
      contactsQuery.reload();
      outboxQuery.reload();
    } catch (error) {
      const message = friendlyError(error);
      setFormError(message);
      setNotice({
        tone: 'warning',
        title: sendMode === 'scheduled' ? 'Zamanlanmış gönderim kaydedilemedi' : 'Gönderim tamamlanamadı',
        text:
          sendMode === 'scheduled'
            ? message
            : `${message} Kuyruğa alınan kayıtlar silinmedi; Gönderim Geçmişi sekmesinden yeniden gönderebilirsiniz.`,
      });
      outboxQuery.reload();
    } finally {
      setSending(false);
      setSendProgress('');
    }
  }

  async function handleFlushOutbox() {
    if (!canSend) return;
    setFlushingQueue(true);
    setNotice(null);
    try {
      const result = await flushQueue();
      setNotice({
        tone: result.failed > 0 ? 'warning' : 'info',
        title: 'Kuyruk gönderimi',
        text: result.processedAny
          ? `${result.sent} e-posta gönderildi, ${result.failed} başarısız.`
          : 'Gönderilecek bekleyen e-posta yok.',
      });
      outboxQuery.reload();
    } catch (error) {
      setNotice({
        tone: 'danger',
        title: 'Kuyruk gönderilemedi',
        text: friendlyError(error),
      });
    } finally {
      setFlushingQueue(false);
    }
  }

  const tabsOptions = [
    { id: 'directory' as Tab, label: 'Rehber', count: contactsQuery.data?.total },
    ...(canSend
      ? [{ id: 'history' as Tab, label: 'Gönderim Geçmişi', count: outboxQuery.data?.summary.total }]
      : []),
  ];
  const schedulePreviewIso = (() => {
    if (!scheduledAt) return null;
    const date = new Date(scheduledAt);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  })();
  const minScheduleInput = toLocalDateTimeInput(new Date(Date.now() + SCHEDULE_MIN_LEAD_MS));

  return (
    <>
      <PageHeader
        title="Kullanıcı Mail'leri"
        subtitle="Tüm kullanıcıların e-posta, telefon, platform/işletim sistemi, son giriş ve giriş sayısı bilgileri; tekli veya toplu e-posta gönderin."
        actions={
          <button
            className="btn subtle"
            onClick={() => {
              contactsQuery.reload();
              if (canSend) outboxQuery.reload();
            }}
            disabled={contactsQuery.loading}
          >
            Yenile
          </button>
        }
      />

      {summary && (
        <div className="stats-grid um-stats">
          <Stat
            label="Toplam kişi"
            value={formatNumber(summary.total_users)}
            hint={`${formatNumber(summary.with_email)} e-posta kayıtlı`}
          />
          <Stat
            label="Telefon kayıtlı"
            value={formatNumber(summary.with_phone)}
            hint={
              summary.with_phone === 0
                ? 'Kayıtlı telefon bulunmuyor'
                : `${formatNumber(summary.total_users - summary.with_phone)} kişide telefon yok`
            }
            tone={summary.with_phone > 0 ? 'default' : 'warning'}
          />
          <Stat
            label="Son 24 saatte giren"
            value={formatNumber(summary.active_24h)}
            hint={`${formatNumber(summary.signed_in)} kişi en az bir kez girdi`}
            tone="positive"
          />
          <Stat
            label="Bugün giriş"
            value={formatNumber(summary.logins_today ?? 0)}
            hint={`${formatNumber(summary.active_today ?? 0)} kişi bugün giriş yaptı`}
            tone="accent"
          />
          <Stat
            label="Toplam giriş"
            value={formatNumber(summary.total_logins)}
            hint="Kayıt + giriş olayları sayılır"
            tone="accent"
          />
        </div>
      )}

      {notice && (
        <InfoBanner tone={notice.tone} title={notice.title}>
          {notice.text}
        </InfoBanner>
      )}

      <Card padded={false} className="um-card">
        <div className="um-tabs-row">
          <Segmented options={tabsOptions} value={tab} onChange={setTab} ariaLabel="Kullanıcı mail görünümü" />
        </div>

        {tab === 'directory' && summary && (
          <div className="um-platform-head">
            <div className="um-platform-tabs" role="tablist" aria-label="Kullanıcı platformu">
              {platformTabs.map((item) => (
                <button
                  key={item.value || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={platformFilter === item.value}
                  className={`um-platform-tab ${platformFilter === item.value ? 'active' : ''}`}
                  onClick={() => changePlatformFilter(item.value)}
                >
                  <span>{item.label}</span>
                  <span className="um-platform-count">{formatNumber(item.count)}</span>
                </button>
              ))}
            </div>
            <div className="um-platform-summary">
              {platformFilter ? (
                <>
                  <strong>{platformLabel(platformFilter)}</strong> · {formatNumber(activePlatformStat?.users ?? 0)} kişi
                  {' · '}Bugün giriş yapan <strong>{formatNumber(activePlatformStat?.active_today ?? 0)}</strong> kişi
                  {' · '}Bugün <strong>{formatNumber(activePlatformStat?.logins_today ?? 0)}</strong> giriş
                  {' · '}Toplam <strong>{formatNumber(activePlatformStat?.total_logins ?? 0)}</strong> giriş
                </>
              ) : (
                <>
                  Android, iOS ve Web kullanıcılarını sekmelerden seçin; kişi sayısı, bugünkü ve toplam girişler
                  görünür.
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'directory' && (
          <>
            <div className="toolbar um-toolbar">
              <label className="search-box um-search">
                <Icon name="search" size={17} />
                <input
                  placeholder="İsim, e-posta, telefon, platform, cihaz veya ID ara…"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setOffset(0);
                  }}
                />
              </label>
              <select
                className="input um-limit"
                title="Sayfada görünecek kişi sayısı"
                aria-label="Sayfada görünecek kişi sayısı"
                value={contactLimit}
                onChange={(event) => {
                  setContactLimit(Number(event.target.value) || DEFAULT_CONTACT_LIMIT);
                  setOffset(0);
                }}
              >
                {CONTACT_LIMIT_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} kişi
                  </option>
                ))}
              </select>
              {contactsQuery.data && (
                <div className="um-toolbar-actions">
                  <button
                    type="button"
                    className="btn small subtle"
                    onClick={() => handleExportPdf('all', false)}
                    disabled={Boolean(pdfBusy)}
                    title="Listelenen tüm kullanıcıları PDF olarak indir"
                  >
                    {pdfBusy === 'pdf:all' ? 'PDF hazırlanıyor…' : 'Tümü PDF'}
                  </button>
                  <button
                    type="button"
                    className="btn small subtle"
                    onClick={() => handleExportPdf('all', true)}
                    disabled={Boolean(pdfBusy)}
                    title="Tüm kullanıcı listesini PDF olarak WhatsApp ile paylaş"
                  >
                    {pdfBusy === 'wa:all' ? 'Hazırlanıyor…' : 'Tümü WhatsApp'}
                  </button>
                  {canSend && (
                    <>
                      <button
                        type="button"
                        className="btn small primary"
                        onClick={openComposeAll}
                        disabled={!summary?.with_email}
                      >
                        <Icon name="mail" size={14} />
                        Tümüne Gönder
                      </button>
                      <button
                        type="button"
                        className="btn small subtle"
                        onClick={togglePageSelection}
                        disabled={pageSelectable.length === 0}
                      >
                        {allPageSelected ? 'Sayfadaki seçimi kaldır' : 'Sayfadakileri seç'}
                      </button>
                      {selectedCount > 0 && (
                        <>
                          <span className="um-selected-count">{selectedCount} seçili</span>
                          <button type="button" className="btn small subtle" onClick={clearSelection}>
                            Temizle
                          </button>
                          {selectedCount === 1 && (
                            <>
                              <button
                                type="button"
                                className="btn small subtle"
                                onClick={() => handleExportPdf('single', false, Object.values(selected)[0])}
                                disabled={Boolean(pdfBusy)}
                              >
                                Seçili PDF
                              </button>
                              <button
                                type="button"
                                className="btn small subtle"
                                onClick={() => handleExportPdf('single', true, Object.values(selected)[0])}
                                disabled={Boolean(pdfBusy)}
                              >
                                WhatsApp
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="btn small primary"
                            onClick={() => openCompose(Object.values(selected))}
                          >
                            <Icon name="mail" size={14} />
                            Toplu Mail Gönder
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {contactsQuery.loading && !contactsQuery.data ? (
              <div className="um-pad">
                <Loading label="Rehber yükleniyor…" />
              </div>
            ) : contactsQuery.error ? (
              <div className="um-pad">
                <ErrorBox error={contactsQuery.error} onRetry={contactsQuery.reload} />
              </div>
            ) : contacts.length === 0 ? (
              <div className="um-pad">
                <Empty
                  title="Kişi bulunamadı"
                  hint={search ? 'Arama kriterine uyan kullanıcı yok.' : 'Henüz kayıtlı kullanıcı yok.'}
                />
              </div>
            ) : (
              <div className="um-directory">
                {grouped.map((group) => (
                  <section key={group.key} className="um-group">
                    <div className="um-group-label">
                      <span>{RECENCY_LABELS[group.key]}</span>
                      <span className="um-group-count">{group.rows.length}</span>
                    </div>
                    <div className="um-list">
                      {group.rows.map((contact) => {
                        const name = contactName(contact);
                        const expanded = expandedId === contact.id;
                        const isSelected = Boolean(selected[contact.id]);
                        const hasEmail = Boolean(contact.email && contact.email.trim());
                        return (
                          <div
                            key={contact.id}
                            className={`um-row ${expanded ? 'expanded' : ''} ${isSelected ? 'selected' : ''}`}
                          >
                            <div className="um-row-main">
                              {canSend && (
                                <input
                                  type="checkbox"
                                  className="um-check"
                                  checked={isSelected}
                                  disabled={!hasEmail}
                                  title={hasEmail ? 'Seç' : 'Geçerli e-posta yok'}
                                  aria-label={`${name} seç`}
                                  onChange={() => toggleSelected(contact)}
                                />
                              )}
                              <button
                                type="button"
                                className="um-row-toggle"
                                onClick={() => setExpandedId(expanded ? null : contact.id)}
                                aria-expanded={expanded}
                              >
                                <span className="um-avatar-wrap">
                                  {contact.avatar_url ? (
                                    <img className="um-avatar" src={contact.avatar_url} alt={name} loading="lazy" />
                                  ) : (
                                    <span className="um-avatar fallback">{contactInitials(contact)}</span>
                                  )}
                                  {contact.online && <span className="um-online-dot" title="Şu anda çevrimiçi" />}
                                </span>
                                <span className="um-body">
                                  <span className="um-name-line">
                                    <strong className="um-name">{name}</strong>
                                    {contact.username && <span className="um-username">@{contact.username}</span>}
                                    {contact.admin_role && (
                                      <Badge tone="violet">{roleLabel(contact.admin_role)}</Badge>
                                    )}
                                    {contact.status && contact.status !== 'active' && (
                                      <Badge tone={statusTone(contact.status)}>{statusLabel(contact.status)}</Badge>
                                    )}
                                  </span>
                                  <span className="um-contact-lines">
                                    <span className={`um-contact-line ${contact.email ? '' : 'missing'}`}>
                                      <span className="um-line-tag">E-posta</span>
                                      <span className="um-line-value">{contact.email || 'E-posta kayıtlı değil'}</span>
                                      {contact.email_confirmed_at && <span className="um-verified">doğrulandı</span>}
                                    </span>
                                    <span className={`um-contact-line ${contact.phone ? '' : 'missing'}`}>
                                      <span className="um-line-tag">Telefon</span>
                                      <span className="um-line-value">
                                        {contact.phone || 'Telefon kayıtlı değil'}
                                      </span>
                                      {contact.phone_confirmed_at && <span className="um-verified">doğrulandı</span>}
                                    </span>
                                  </span>
                                  <span className="um-meta-line">
                                    <span
                                      className={`um-platform-pill plat-${contact.client_platform ?? 'unknown'}`}
                                      title={`Platform: ${platformLabel(contact.client_platform)}${contact.os_name ? ` · ${osText(contact)}` : ''}${contact.app_version ? ` · Sigo ${contact.app_version}` : ''}`}
                                    >
                                      {platformShort(contact)}
                                    </span>
                                    <span
                                      className={`um-today-pill ${(contact.logins_today ?? 0) > 0 ? 'has' : ''}`}
                                      title="Bugünkü giriş sayısı"
                                    >
                                      Bugün <strong>{formatNumber(contact.logins_today ?? 0)}</strong> giriş
                                    </span>
                                    <span className="um-dot um-today-dot">•</span>
                                    <span>
                                      Son giriş:{' '}
                                      <strong>
                                        {contact.last_login_at ? relativeTime(contact.last_login_at) : 'Hiç giriş yapmadı'}
                                      </strong>
                                    </span>
                                    <span className="um-dot">•</span>
                                    <span>
                                      <strong>{formatNumber(contact.login_count)}</strong> kez giriş
                                    </span>
                                    <span className="um-dot um-meta-created-dot">•</span>
                                    <span className="um-meta-created">Kayıt: {formatDateTime(contact.created_at)}</span>
                                  </span>
                                </span>
                                <Icon name={expanded ? 'chevronDown' : 'chevronRight'} size={16} />
                              </button>
                              {canSend && (
                                <button
                                  type="button"
                                  className="btn small um-mail-btn"
                                  disabled={!hasEmail}
                                  title={hasEmail ? `${name} adlı kullanıcıya e-posta gönder` : 'Geçerli e-posta yok'}
                                  onClick={() => openCompose([contact])}
                                >
                                  <Icon name="mail" size={14} />
                                  <span className="um-mail-btn-label">Mail Gönder</span>
                                </button>
                              )}
                            </div>
                            {expanded && (
                              <div className="um-detail">
                                <div className="um-detail-actions">
                                  <button
                                    type="button"
                                    className="btn small subtle"
                                    onClick={() => handleExportPdf('single', false, contact)}
                                    disabled={Boolean(pdfBusy)}
                                  >
                                    {pdfBusy === `pdf:single:${contact.id}` ? 'PDF hazırlanıyor…' : 'PDF İndir'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn small subtle"
                                    onClick={() => handleExportPdf('single', true, contact)}
                                    disabled={Boolean(pdfBusy)}
                                  >
                                    WhatsApp ile Gönder
                                  </button>
                                </div>
                                <div className="um-detail-grid">
                                  <div>
                                    <span>Kullanıcı ID</span>
                                    <strong>{contact.id}</strong>
                                  </div>
                                  <div>
                                    <span>Kullanıcı adı</span>
                                    <strong>{contact.username ? `@${contact.username}` : '—'}</strong>
                                  </div>
                                  <div>
                                    <span>Ad Soyad</span>
                                    <strong>
                                      {[contact.first_name, contact.last_name].filter(Boolean).join(' ') || '—'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>E-posta</span>
                                    <strong>{contact.email || 'Kayıtlı değil'}</strong>
                                  </div>
                                  <div>
                                    <span>E-posta doğrulama</span>
                                    <strong>
                                      {contact.email_confirmed_at ? formatDateTime(contact.email_confirmed_at) : 'Doğrulanmadı'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Telefon</span>
                                    <strong>{contact.phone || 'Kayıtlı değil'}</strong>
                                  </div>
                                  <div>
                                    <span>Telefon doğrulama</span>
                                    <strong>
                                      {contact.phone_confirmed_at ? formatDateTime(contact.phone_confirmed_at) : '—'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Durum</span>
                                    <strong>
                                      <Badge tone={statusTone(contact.status)}>{statusLabel(contact.status)}</Badge>
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Ülke</span>
                                    <strong>{contact.country_code ? `${countryLabel(contact.country_code)} (${contact.country_code})` : '—'}</strong>
                                  </div>
                                  <div>
                                    <span>Dil</span>
                                    <strong>{languageLabel(contact.language)}</strong>
                                  </div>
                                  <div>
                                    <span>Son giriş</span>
                                    <strong>
                                      {contact.last_login_at
                                        ? `${formatDateTime(contact.last_login_at)} (${relativeTime(contact.last_login_at)})`
                                        : 'Hiç giriş yapmadı'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Giriş sayısı</span>
                                    <strong>{formatNumber(contact.login_count)}</strong>
                                  </div>
                                  <div>
                                    <span>Bugünkü giriş</span>
                                    <strong>{formatNumber(contact.logins_today ?? 0)} kez</strong>
                                  </div>
                                  <div>
                                    <span>Platform</span>
                                    <strong>{platformLabel(contact.client_platform)}</strong>
                                  </div>
                                  <div>
                                    <span>İşletim sistemi</span>
                                    <strong>{osText(contact)}</strong>
                                  </div>
                                  <div>
                                    <span>Cihaz modeli</span>
                                    <strong>{contact.device_model || '—'}</strong>
                                  </div>
                                  <div>
                                    <span>Uygulama sürümü</span>
                                    <strong>{contact.app_version || '—'}</strong>
                                  </div>
                                  <div>
                                    <span>Tarayıcı</span>
                                    <strong>{contact.browser || '—'}</strong>
                                  </div>
                                  <div>
                                    <span>İstemci son görülme</span>
                                    <strong>
                                      {contact.client_last_seen_at
                                        ? `${formatDateTime(contact.client_last_seen_at)} (${relativeTime(contact.client_last_seen_at)})`
                                        : '—'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Son görülme</span>
                                    <strong>
                                      {contact.last_seen_at
                                        ? `${formatDateTime(contact.last_seen_at)} (${relativeTime(contact.last_seen_at)})`
                                        : '—'}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Çevrimiçi</span>
                                    <strong>{contact.online ? 'Evet' : 'Hayır'}</strong>
                                  </div>
                                  <div>
                                    <span>Kayıt tarihi</span>
                                    <strong>{formatDateTime(contact.created_at)}</strong>
                                  </div>
                                  <div>
                                    <span>Yönetici rolü</span>
                                    <strong>{contact.admin_role ? roleLabel(contact.admin_role) : '—'}</strong>
                                  </div>
                                  <div>
                                    <span>Kısa ID</span>
                                    <strong>{shortId(contact.id)}</strong>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {contactsQuery.data && (
              <div className="um-pager-wrap">
                <Pager
                  total={contactsQuery.data.total}
                  limit={contactsQuery.data.limit}
                  offset={contactsQuery.data.offset}
                  onChange={(next) => setOffset(next)}
                />
              </div>
            )}
          </>
        )}

        {tab === 'history' && canSend && (
          <>
            <div className="toolbar um-toolbar">
              <select
                className="input um-filter"
                value={outboxStatus}
                onChange={(event) => {
                  setOutboxStatus(event.target.value as OutboxFilter);
                  setOutboxOffset(0);
                }}
              >
                <option value="">Tüm durumlar</option>
                <option value="queued">Kuyrukta</option>
                <option value="scheduled">Zamanlandı</option>
                <option value="sending">Gönderiliyor</option>
                <option value="sent">Gönderildi</option>
                <option value="failed">Başarısız</option>
              </select>
              {outboxQuery.data && (
                <div className="um-outbox-summary">
                  <Badge tone="amber">Kuyrukta {formatNumber(outboxQuery.data.summary.queued)}</Badge>
                  <Badge tone="violet">Zamanlandı {formatNumber(outboxQuery.data.summary.scheduled)}</Badge>
                  <Badge tone="blue">Gönderiliyor {formatNumber(outboxQuery.data.summary.sending)}</Badge>
                  <Badge tone="green">Gönderildi {formatNumber(outboxQuery.data.summary.sent)}</Badge>
                  <Badge tone="red">Başarısız {formatNumber(outboxQuery.data.summary.failed)}</Badge>
                </div>
              )}
              <div className="um-toolbar-actions">
                <button
                  type="button"
                  className="btn small primary"
                  onClick={handleFlushOutbox}
                  disabled={flushingQueue || outboxQuery.loading}
                >
                  {flushingQueue ? 'Kuyruk gönderiliyor…' : 'Bekleyenleri Gönder'}
                </button>
              </div>
            </div>

            {outboxQuery.loading && !outboxQuery.data ? (
              <div className="um-pad">
                <Loading label="Gönderim geçmişi yükleniyor…" />
              </div>
            ) : outboxQuery.error ? (
              <div className="um-pad">
                <ErrorBox error={outboxQuery.error} onRetry={outboxQuery.reload} />
              </div>
            ) : (outboxQuery.data?.rows.length ?? 0) === 0 ? (
              <div className="um-pad">
                <Empty title="Gönderim kaydı yok" hint="Gönderilen veya kuyruğa alınan e-posta bulunmuyor." />
              </div>
            ) : (
              <div className="um-history">
                {outboxQuery.data?.rows.map((row) => {
                  const status = isFutureScheduledRow(row)
                    ? SCHEDULED_BADGE
                    : (OUTBOX_LABELS[row.status] ?? OUTBOX_LABELS.queued);
                  return (
                    <div key={row.id} className="um-history-row">
                      <div className="um-history-main">
                        <div className="um-history-recipient">
                          <strong>{row.recipient_name || row.recipient_email}</strong>
                          <span className="um-history-email">{row.recipient_email}</span>
                        </div>
                        <div className="um-history-subject">{row.subject}</div>
                        <div className="um-history-meta">
                          <Badge tone={status.tone}>{status.label}</Badge>
                          <span>Deneme: {row.attempts}</span>
                          <span>Kuyruk: {formatDateTime(row.created_at)}</span>
                          {row.scheduled_at && <span>Planlanan: {formatDateTime(row.scheduled_at)}</span>}
                          {row.sent_at && <span>Gönderim: {formatDateTime(row.sent_at)}</span>}
                          {row.created_by_username && <span>Gönderen: @{row.created_by_username}</span>}
                        </div>
                        {row.error && <div className="um-history-error">Hata: {row.error}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {outboxQuery.data && (
              <div className="um-pager-wrap">
                <Pager
                  total={outboxQuery.data.total}
                  limit={outboxQuery.data.limit}
                  offset={outboxQuery.data.offset}
                  onChange={(next) => setOutboxOffset(next)}
                />
              </div>
            )}
          </>
        )}
      </Card>

      <Modal
        open={composeOpen}
        title={
          composeAll
            ? 'Tüm Kullanıcılara E-posta Gönder'
            : composeRecipients.length === 1
              ? 'E-posta Gönder'
              : `Toplu E-posta Gönder (${composeRecipients.length} kişi)`
        }
        subtitle={
          composeAll
            ? `${formatNumber(summary?.with_email ?? 0)} geçerli e-posta adresine aynı konu ve mesaj gönderilir.`
            : composeRecipients.length === 1
              ? `${contactName(composeRecipients[0])} · ${composeRecipients[0]?.email ?? ''}`
              : 'Seçilen tüm kullanıcılara aynı konu ve mesaj gönderilir.'
        }
        onClose={() => {
          if (!sending) setComposeOpen(false);
        }}
        wide
        footer={
          <>
            <button
              type="button"
              className="btn subtle"
              onClick={() => setComposeOpen(false)}
              disabled={sending}
            >
              Vazgeç
            </button>
            <button type="button" className="btn primary" onClick={handleSend} disabled={sending}>
              {sending
                ? sendMode === 'scheduled'
                  ? 'Zamanlanıyor…'
                  : 'Gönderiliyor…'
                : sendMode === 'scheduled'
                  ? composeAll
                    ? 'Tümünü Zamanla'
                    : composeRecipients.length === 1
                      ? 'Zamanla'
                      : `${composeRecipients.length} Kişiye Zamanla`
                  : composeAll
                    ? 'Tümüne Gönder'
                    : composeRecipients.length === 1
                      ? 'Gönder'
                      : `${composeRecipients.length} Kişiye Gönder`}
            </button>
          </>
        }
      >
        <div className="um-compose">
          {composeAll && (
            <div className="um-recipients">
              <div className="um-recipients-head">
                <strong>Tüm kullanıcılar ({formatNumber(summary?.with_email ?? 0)} e-posta)</strong>
                <span className="muted">Geçerli e-postası olmayan hesaplar gönderimden önce atlanır.</span>
              </div>
            </div>
          )}
          {!composeAll && composeRecipients.length > 1 && (
            <div className="um-recipients">
              <div className="um-recipients-head">
                <strong>Alıcılar ({composeRecipients.length})</strong>
                <span className="muted">Geçerli e-postası olmayanlar gönderimden önce atlanır.</span>
              </div>
              <div className="um-recipient-chips">
                {composeRecipients.slice(0, 40).map((contact) => (
                  <span key={contact.id} className="um-recipient-chip">
                    {contactName(contact)}
                    <small>{contact.email}</small>
                  </span>
                ))}
                {composeRecipients.length > 40 && (
                  <span className="um-recipient-chip more">+{composeRecipients.length - 40} kişi daha</span>
                )}
              </div>
            </div>
          )}

          <Field label="Konu" required hint={`${subject.trim().length} / ${SUBJECT_MAX} karakter`}>
            <input
              className="input"
              value={subject}
              maxLength={SUBJECT_MAX}
              placeholder="Örn. Sigo Chat'ten önemli bir duyuru"
              onChange={(event) => setSubject(event.target.value)}
              disabled={sending}
            />
          </Field>

          <Field label="Mesaj" required hint={`${bodyText.trim().length} / ${BODY_MAX} karakter`}>
            <textarea
              className="input um-textarea"
              value={bodyText}
              maxLength={BODY_MAX}
              rows={10}
              placeholder="E-posta içeriğini buraya yazın…"
              onChange={(event) => setBodyText(event.target.value)}
              disabled={sending}
            />
          </Field>

          <Field label="Gönderim zamanı" required>
            <Segmented
              options={[
                { id: 'now' as SendMode, label: 'Hemen Gönder' },
                { id: 'scheduled' as SendMode, label: 'Zamanlanmış Gönder' },
              ]}
              value={sendMode}
              onChange={(next) => {
                if (sending) return;
                setSendMode(next);
                setFormError(null);
              }}
              ariaLabel="Gönderim zamanı"
            />
          </Field>

          {sendMode === 'scheduled' && (
            <div className="um-schedule">
              <Field
                label="Gönderim tarihi ve saati"
                required
                hint="Cihazınızın yerel saatine göre seçilir. E-posta bu saatte otomatik olarak gönderilir."
              >
                <input
                  type="datetime-local"
                  className="input"
                  value={scheduledAt}
                  min={minScheduleInput}
                  step={60}
                  onChange={(event) => setScheduledAt(event.target.value)}
                  disabled={sending}
                />
              </Field>
              <div className="um-schedule-presets">
                <button
                  type="button"
                  className="btn small subtle"
                  onClick={() => setScheduledAt(scheduleInOneHour())}
                  disabled={sending}
                >
                  1 saat sonra
                </button>
                <button
                  type="button"
                  className="btn small subtle"
                  onClick={() => setScheduledAt(scheduleTomorrowTen())}
                  disabled={sending}
                >
                  Yarın 10:00
                </button>
                <button
                  type="button"
                  className="btn small subtle"
                  onClick={() => setScheduledAt(scheduleInThreeDays())}
                  disabled={sending}
                >
                  3 gün sonra
                </button>
              </div>
              {schedulePreviewIso && (
                <div className="um-schedule-preview">
                  Seçilen zaman: <strong>{formatDateTime(schedulePreviewIso)}</strong>
                </div>
              )}
            </div>
          )}

          {sending && sendProgress && (
            <InfoBanner tone="info" title="Gönderim sürüyor">
              {sendProgress}
            </InfoBanner>
          )}

          {formError && (
            <InfoBanner tone="danger" title="Hata">
              {formError}
            </InfoBanner>
          )}

          {sendResult && !formError && (
            <InfoBanner tone={sendResult.failed > 0 ? 'warning' : 'info'} title="Sonuç">
              {sendResult.scheduledAt ? (
                <>
                  {sendResult.queued} e-posta {formatDateTime(sendResult.scheduledAt)} tarihinde otomatik
                  gönderilmek üzere zamanlandı
                  {sendResult.skipped > 0 ? `, ${sendResult.skipped} kişi atlandı` : ''}.
                </>
              ) : (
                <>
                  {sendResult.queued} kuyruğa alındı{sendResult.skipped > 0 ? `, ${sendResult.skipped} atlandı` : ''}{' '}
                  · {sendResult.sent} gönderildi{sendResult.failed > 0 ? `, ${sendResult.failed} başarısız` : ''}.
                </>
              )}
            </InfoBanner>
          )}
        </div>
      </Modal>
    </>
  );
}
