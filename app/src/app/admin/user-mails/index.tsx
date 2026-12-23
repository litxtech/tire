import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  AdminApiError,
  adminErrorMessage,
  adminRpc,
  type Paged,
} from '@/features/admin/api';
import {
  fmtDateTime,
  fmtNumber,
  fmtRelative,
  shortId,
} from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { accountStatus, adminRole } from '@/features/admin/labels';
import { createMailPdf, shareMailPdf } from '@/features/admin/userMailsPdf';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SegmentedControl,
  Sheet,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';
import { supabase } from '@/services/supabase';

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

interface ContactListResponse extends Paged<MailContact> {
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
  created_at: string;
  scheduled_at: string | null;
  sent_at: string | null;
  created_by_username: string | null;
}

interface OutboxSummary {
  total: number;
  queued: number;
  scheduled: number;
  sending: number;
  sent: number;
  failed: number;
}

interface OutboxResponse extends Paged<OutboxRow> {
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

function platformMeta(contact: MailContact): { label: string; short: string; bg: string; fg: string } {
  const key = contact.client_platform;
  const label = platformLabel(key);
  let short = 'Platform yok';
  if (key) {
    if (key === 'web') {
      if (contact.os_name && contact.os_name !== 'web') short = `${label} · ${contact.os_name}`;
      else if (contact.browser) short = `${label} · ${contact.browser}`;
      else short = label;
    } else if (contact.os_name && contact.os_version) {
      short = `${label} ${contact.os_version}`;
    } else if (contact.os_name && contact.os_name !== label) {
      short = `${label} · ${contact.os_name}`;
    } else {
      short = label;
    }
  }
  if (key === 'ios') return { label, short, bg: colors.accentSoft, fg: colors.accent };
  if (key === 'android') return { label, short, bg: colors.successSoft, fg: colors.success };
  if (key === 'web') return { label, short, bg: colors.warningSoft, fg: colors.warning };
  return { label, short, bg: colors.surfaceStrong, fg: colors.textSecondary };
}
type ListItem =
  | { type: 'group'; key: string; label: string; count: number }
  | { type: 'contact'; key: string; contact: MailContact };

const DEFAULT_LIMIT = 25;
const LIMIT_OPTIONS = [25, 50, 100, 250, 500];
const ALL_FETCH_PAGE_SIZE = 500;
const OUTBOX_LIMIT = 25;
const SUBJECT_MAX = 200;
const BODY_MAX = 20000;
const MAX_FLUSH_ROUNDS = 40;

const OUTBOX_FILTER_OPTIONS = [
  { value: '', label: 'Tümü' },
  { value: 'queued', label: 'Kuyrukta' },
  { value: 'scheduled', label: 'Zamanlandı' },
  { value: 'sending', label: 'Gönderiliyor' },
  { value: 'sent', label: 'Gönderildi' },
  { value: 'failed', label: 'Başarısız' },
];

const OUTBOX_META: Record<OutboxRow['status'], { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }> = {
  queued: { label: 'Kuyrukta', tone: 'warning' },
  sending: { label: 'Gönderiliyor', tone: 'accent' },
  sent: { label: 'Gönderildi', tone: 'success' },
  failed: { label: 'Başarısız', tone: 'danger' },
};
const SCHEDULED_META: { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' } = {
  label: 'Zamanlandı',
  tone: 'accent',
};
const SCHEDULE_MIN_LEAD_MS = 60_000;
const SCHEDULE_MAX_LEAD_MS = 366 * 86400e3;
const SCHEDULE_PRESETS: { key: string; label: string; getTime: () => number }[] = [
  { key: '1h', label: '1 saat sonra', getTime: () => Date.now() + 3600e3 },
  {
    key: 'tomorrow10',
    label: 'Yarın 10:00',
    getTime: () => {
      const date = new Date();
      date.setDate(date.getDate() + 1);
      date.setHours(10, 0, 0, 0);
      return date.getTime();
    },
  },
  { key: '3d', label: '3 gün sonra', getTime: () => Date.now() + 3 * 86400e3 },
  { key: '1w', label: '1 hafta sonra', getTime: () => Date.now() + 7 * 86400e3 },
];

function scheduleIsoForKey(key: string): string {
  const preset = SCHEDULE_PRESETS.find((item) => item.key === key) ?? SCHEDULE_PRESETS[0];
  const date = new Date(preset.getTime());
  date.setSeconds(0, 0);
  return date.toISOString();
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

function contactHandle(contact: MailContact): string {
  const parts = [contact.first_name, contact.last_name].filter(Boolean).join(' ').trim();
  return parts;
}

function groupKey(iso: string | null): { key: string; label: string } {
  if (!iso) return { key: 'never', label: 'Hiç giriş yapmadı' };
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return { key: 'never', label: 'Hiç giriş yapmadı' };
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (time >= startOfToday) return { key: 'today', label: 'Bugün' };
  const diff = Date.now() - time;
  if (diff < 7 * 86400e3) return { key: 'week', label: 'Bu hafta' };
  if (diff < 30 * 86400e3) return { key: 'month', label: 'Bu ay' };
  return { key: 'older', label: 'Daha önce' };
}

function buildListItems(rows: MailContact[]): ListItem[] {
  const items: ListItem[] = [];
  let lastGroup = '';
  for (const contact of rows) {
    const group = groupKey(contact.last_login_at);
    if (group.key !== lastGroup) {
      lastGroup = group.key;
      const count = rows.filter((row) => groupKey(row.last_login_at).key === group.key).length;
      items.push({ type: 'group', key: `group-${group.key}`, label: group.label, count });
    }
    items.push({ type: 'contact', key: contact.id, contact });
  }
  return items;
}

async function invokeFlush(): Promise<{ sent: number; failed: number; processed: number }> {
  const { data, error } = await supabase.functions.invoke<{
    sent?: number;
    failed?: number;
    processed?: number;
  }>('send-user-email', { body: { action: 'flush' } });
  if (error) {
    let message = error.message || 'E-posta gönderim servisine ulaşılamadı.';
    const context = (error as unknown as { context?: { json?: () => Promise<unknown>; body?: unknown } })
      .context;
    if (context?.json) {
      try {
        const parsed = (await context.json()) as { error?: string } | null;
        if (parsed?.error) message = parsed.error;
      } catch {
        // yanıt gövdesi okunamazsa genel mesaj kullanılır
      }
    } else if (context?.body && typeof context.body === 'object' && 'error' in context.body) {
      message = String((context.body as { error?: unknown }).error ?? message);
    }
    if (/forbidden/i.test(message)) message = 'Bu işlem için yetkiniz yok.';
    throw new AdminApiError(null, message);
  }
  const sent = Number(data?.sent ?? 0);
  const failed = Number(data?.failed ?? 0);
  const processed = Number(data?.processed ?? sent + failed);
  return { sent, failed, processed };
}

export default function AdminUserMailsScreen() {
  const { has } = useAdmin();
  const canSend = has('users.mail.send');

  const [tab, setTab] = useState<Tab>('directory');
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('');
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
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
  const [scheduleKey, setScheduleKey] = useState('1h');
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
  const [notice, setNotice] = useState<{ tone: 'info' | 'warning' | 'danger'; text: string } | null>(null);

  const debounced = useDebouncedValue(search);

  const loadContacts = useCallback(
    () =>
      adminRpc<ContactListResponse>('admin_list_user_mail_contacts', {
        p_search: debounced || null,
        p_limit: limit,
        p_offset: offset,
        p_platform: platformFilter || null,
      }),
    [debounced, platformFilter, limit, offset]
  );
  const contactsQuery = useAdminQuery(loadContacts);

  const loadOutbox = useCallback(() => {
    if (!canSend) {
      return Promise.resolve<OutboxResponse>({
        total: 0,
        limit: OUTBOX_LIMIT,
        offset: 0,
        rows: [],
        summary: { total: 0, queued: 0, scheduled: 0, sending: 0, sent: 0, failed: 0 },
      });
    }
    return adminRpc<OutboxResponse>('admin_list_user_email_outbox', {
      p_status: outboxStatus || null,
      p_limit: OUTBOX_LIMIT,
      p_offset: outboxOffset,
    });
  }, [canSend, outboxStatus, outboxOffset]);
  const outboxQuery = useAdminQuery(loadOutbox, canSend && tab === 'history');

  const contacts = useMemo(() => contactsQuery.data?.rows ?? [], [contactsQuery.data]);
  const listItems = useMemo(() => buildListItems(contacts), [contacts]);
  const selectedIds = useMemo(() => Object.keys(selected), [selected]);
  const selectedCount = selectedIds.length;
  const selectableContacts = useMemo(
    () => contacts.filter((contact) => Boolean(contact.email && contact.email.trim())),
    [contacts]
  );
  const allSelected =
    selectableContacts.length > 0 && selectableContacts.every((contact) => Boolean(selected[contact.id]));
  const summary = contactsQuery.data?.summary;
  const platformStats = summary?.platforms;
  const platformOptions = [
    { value: '', label: `Tümü (${fmtNumber(summary?.total_users ?? contactsQuery.data?.total ?? 0)})` },
    { value: 'android', label: `Android (${fmtNumber(platformStats?.android?.users ?? 0)})` },
    { value: 'ios', label: `iOS (${fmtNumber(platformStats?.ios?.users ?? 0)})` },
    { value: 'web', label: `Web (${fmtNumber(platformStats?.web?.users ?? 0)})` },
    { value: 'unknown', label: `Bilinmiyor (${fmtNumber(platformStats?.unknown?.users ?? 0)})` },
  ];
  const activePlatformStat = platformFilter ? platformStats?.[platformFilter] : null;

  function toggleSelect(contact: MailContact) {
    if (!canSend || !contact.email || !contact.email.trim()) return;
    setSelected((prev) => {
      const next = { ...prev };
      if (next[contact.id]) delete next[contact.id];
      else next[contact.id] = contact;
      return next;
    });
  }

  function toggleSelectPage() {
    if (!canSend) return;
    setSelected((prev) => {
      const next = { ...prev };
      if (allSelected) {
        for (const contact of selectableContacts) delete next[contact.id];
      } else {
        for (const contact of selectableContacts) next[contact.id] = contact;
      }
      return next;
    });
  }

  function openCompose(recipients: MailContact[]) {
    if (!canSend) return;
    const withEmail = recipients.filter((contact) => Boolean(contact.email && contact.email.trim()));
    if (withEmail.length === 0) {
      setNotice({ tone: 'warning', text: 'Seçilen kullanıcıların geçerli bir e-posta adresi bulunmuyor.' });
      return;
    }
    setComposeAll(false);
    setComposeRecipients(withEmail);
    setSubject('');
    setBodyText('');
    setSendMode('now');
    setScheduleKey('1h');
    setFormError(null);
    setSendResult(null);
    setSendProgress('');
    setNotice(null);
    setComposeOpen(true);
  }

  function openComposeAll() {
    if (!canSend) return;
    if ((summary?.with_email ?? 0) === 0) {
      setNotice({ tone: 'warning', text: 'E-posta adresi kayıtlı kullanıcı bulunmuyor.' });
      return;
    }
    setComposeAll(true);
    setComposeRecipients([]);
    setSubject('');
    setBodyText('');
    setSendMode('now');
    setScheduleKey('1h');
    setFormError(null);
    setSendResult(null);
    setSendProgress('');
    setNotice(null);
    setComposeOpen(true);
  }

  async function fetchAllContacts(): Promise<MailContact[]> {
    const collected: MailContact[] = [];
    let pageOffset = 0;
    for (let page = 0; page < 60; page += 1) {
      const response = await adminRpc<ContactListResponse>('admin_list_user_mail_contacts', {
        p_search: debounced || null,
        p_limit: ALL_FETCH_PAGE_SIZE,
        p_offset: pageOffset,
        p_platform: platformFilter || null,
      });
      const rows = response.rows ?? [];
      collected.push(...rows);
      if (rows.length === 0 || collected.length >= response.total) break;
      pageOffset += rows.length;
    }
    return collected;
  }

  async function handleExportPdf(mode: 'all' | 'single', contact?: MailContact, viaWhatsApp = false) {
    if (pdfBusy) return;
    const busyKey = `${viaWhatsApp ? 'wa' : 'pdf'}:${mode}${mode === 'single' && contact ? `:${contact.id}` : ''}`;
    setPdfBusy(busyKey);
    setNotice(null);
    try {
      const rows = mode === 'single' && contact ? [contact] : await fetchAllContacts();
      if (rows.length === 0) {
        setNotice({ tone: 'warning', text: 'PDF oluşturmak için kullanıcı bulunamadı.' });
        return;
      }
      const payload = await createMailPdf(rows, mode === 'single' ? 'single' : 'all');
      await shareMailPdf(payload.uri, viaWhatsApp ? 'WhatsApp ile Gönder' : payload.filename);
      setNotice({
        tone: 'info',
        text: viaWhatsApp
          ? `${fmtNumber(rows.length)} kişilik PDF hazırlandı. Açılan paylaşım menüsünden WhatsApp'ı seçin.`
          : `${fmtNumber(rows.length)} kişilik PDF hazırlandı: ${payload.filename}`,
      });
    } catch (error) {
      setNotice({ tone: 'danger', text: adminErrorMessage(error) });
    } finally {
      setPdfBusy(null);
    }
  }

  async function flushLoop() {
    let sent = 0;
    let failed = 0;
    let processedAny = false;
    for (let round = 0; round < MAX_FLUSH_ROUNDS; round += 1) {
      const result = await invokeFlush();
      sent += result.sent;
      failed += result.failed;
      if (result.processed > 0) processedAny = true;
      if (result.processed === 0) break;
    }
    return { sent, failed, processedAny };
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
      const date = new Date(scheduleIsoForKey(scheduleKey));
      const time = date.getTime();
      if (Number.isNaN(time)) {
        setFormError('Geçerli bir gönderim zamanı seçin.');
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
      sendMode === 'scheduled'
        ? 'Zamanlanmış gönderim kaydediliyor…'
        : composeAll
          ? 'Tüm kullanıcılar kuyruğa alınıyor…'
          : 'Alıcılar kuyruğa alınıyor…'
    );
    try {
      const queued = composeAll
        ? await adminRpc<{ batch_id: string; queued: number; skipped: number; scheduled_at?: string | null }>(
            'admin_queue_all_user_emails',
            {
              p_subject: trimmedSubject,
              p_body_text: trimmedBody,
              p_body_html: null,
              p_scheduled_at: scheduledIso,
            }
          )
        : await adminRpc<{ batch_id: string; queued: number; skipped: number; scheduled_at?: string | null }>(
            'admin_queue_user_email',
            {
              p_user_ids: composeRecipients.map((contact) => contact.id),
              p_subject: trimmedSubject,
              p_body_text: trimmedBody,
              p_body_html: null,
              p_scheduled_at: scheduledIso,
            }
          );

      if (scheduledIso) {
        setSendResult({
          queued: queued.queued,
          skipped: queued.skipped,
          sent: 0,
          failed: 0,
          scheduledAt: scheduledIso,
        });
        setNotice({
          tone: 'info',
          text: `${queued.queued} e-posta ${fmtDateTime(scheduledIso)} tarihinde otomatik olarak gönderilecek${queued.skipped > 0 ? `, ${queued.skipped} kişi atlandı` : ''}.`,
        });
        setSelected({});
        contactsQuery.reload();
        if (canSend) outboxQuery.reload();
        return;
      }

      setSendProgress(`${queued.queued} e-posta kuyruğa alındı, gönderim başlatılıyor…`);
      const flushed = await flushLoop();
      setSendResult({
        queued: queued.queued,
        skipped: queued.skipped,
        sent: flushed.sent,
        failed: flushed.failed,
        scheduledAt: null,
      });
      setNotice({
        tone: flushed.failed > 0 ? 'warning' : 'info',
        text:
          flushed.failed > 0
            ? `${flushed.sent} e-posta gönderildi, ${flushed.failed} başarısız oldu. Gönderim Geçmişi'nden tekrar deneyebilirsiniz.`
            : `${flushed.sent} e-posta başarıyla gönderildi.`,
      });
      setSelected({});
      contactsQuery.reload();
      if (canSend) outboxQuery.reload();
    } catch (error) {
      const message = adminErrorMessage(error);
      setFormError(message);
      setNotice({
        tone: 'warning',
        text:
          sendMode === 'scheduled'
            ? message
            : `${message} Kuyruğa alınan kayıtlar silinmedi; Gönderim Geçmişi'nden yeniden gönderebilirsiniz.`,
      });
      if (canSend) outboxQuery.reload();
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
      const result = await flushLoop();
      setNotice({
        tone: result.failed > 0 ? 'warning' : 'info',
        text: result.processedAny
          ? `${result.sent} e-posta gönderildi, ${result.failed} başarısız.`
          : 'Gönderilecek bekleyen e-posta yok.',
      });
      outboxQuery.reload();
    } catch (error) {
      setNotice({ tone: 'danger', text: adminErrorMessage(error) });
    } finally {
      setFlushingQueue(false);
    }
  }

  const schedulePreviewIso = scheduleIsoForKey(scheduleKey);

  const header = (
    <View style={{ gap: spacing.md }}>
      <AdminHeader
        title="Kullanıcı Mail'leri"
        subtitle="E-posta, telefon, platform/işletim sistemi, son giriş ve günlük giriş rehberi; Android/iOS/Web sekmeleri, PDF/WhatsApp paylaşımı ve toplu mail."
      />

      {notice ? <InfoBanner tone={notice.tone}>{notice.text}</InfoBanner> : null}

      {summary ? (
        <StatGrid>
          <StatTile
            label="Toplam kişi"
            value={fmtNumber(summary.total_users)}
            hint={`${fmtNumber(summary.with_email)} e-posta kayıtlı`}
          />
          <StatTile
            label="Telefon kayıtlı"
            value={fmtNumber(summary.with_phone)}
            hint={summary.with_phone === 0 ? 'Kayıtlı telefon yok' : `${fmtNumber(summary.total_users - summary.with_phone)} kişide yok`}
            tone={summary.with_phone === 0 ? 'danger' : 'default'}
          />
          <StatTile
            label="Son 24 saatte giren"
            value={fmtNumber(summary.active_24h)}
            hint={`${fmtNumber(summary.signed_in)} kişi en az bir kez girdi`}
            tone="success"
          />
          <StatTile
            label="Bugün giriş"
            value={fmtNumber(summary.logins_today ?? 0)}
            hint={`${fmtNumber(summary.active_today ?? 0)} kişi bugün giriş yaptı`}
            tone="accent"
          />
          <StatTile
            label="Toplam giriş"
            value={fmtNumber(summary.total_logins)}
            hint="Kayıt + giriş olayları"
          />
        </StatGrid>
      ) : null}

      <SegmentedControl
        options={
          canSend
            ? [
                { value: 'directory', label: 'Rehber' },
                { value: 'history', label: 'Gönderim Geçmişi' },
              ]
            : [{ value: 'directory', label: 'Rehber' }]
        }
        value={tab}
        onChange={(value) => {
          const next = value === 'history' && canSend ? 'history' : 'directory';
          setTab(next);
          setNotice(null);
        }}
      />

      {tab === 'directory' ? (
        <>
          <SearchField
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setOffset(0);
              setExpandedId(null);
            }}
            placeholder="İsim, kullanıcı adı, e-posta, telefon, platform, cihaz veya ID ara"
          />
          {summary ? (
            <View style={{ gap: spacing.xs }}>
              <AppText variant="small" color={colors.textSecondary}>
                Kullanıcılar — platform
              </AppText>
              <ChipBar
                options={platformOptions}
                value={platformFilter}
                onChange={(value) => {
                  setPlatformFilter(value as PlatformFilter);
                  setOffset(0);
                  setExpandedId(null);
                }}
              />
              {platformFilter ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {platformLabel(platformFilter)} · {fmtNumber(activePlatformStat?.users ?? 0)} kişi · Bugün giriş yapan{' '}
                  {fmtNumber(activePlatformStat?.active_today ?? 0)} kişi ({fmtNumber(activePlatformStat?.logins_today ?? 0)}{' '}
                  giriş) · Toplam {fmtNumber(activePlatformStat?.total_logins ?? 0)} giriş
                </AppText>
              ) : (
                <AppText variant="small" color={colors.textSecondary}>
                  Android {fmtNumber(platformStats?.android?.users ?? 0)} · iOS {fmtNumber(platformStats?.ios?.users ?? 0)} ·
                  Web {fmtNumber(platformStats?.web?.users ?? 0)} · Bilinmiyor {fmtNumber(platformStats?.unknown?.users ?? 0)}
                </AppText>
              )}
            </View>
          ) : null}
          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary}>
              Tek seferde gösterilecek kişi
            </AppText>
            <ChipBar
              options={LIMIT_OPTIONS.map((value) => ({ value: String(value), label: String(value) }))}
              value={String(limit)}
              onChange={(value) => {
                const next = Number(value);
                if (!Number.isFinite(next) || next <= 0) return;
                setLimit(next);
                setOffset(0);
                setExpandedId(null);
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
            <ActionPill
              label={pdfBusy === 'pdf:all' ? 'PDF hazırlanıyor…' : 'Tümü PDF'}
              icon="document-text-outline"
              tone="neutral"
              disabled={Boolean(pdfBusy) || (summary?.total_users ?? 0) === 0}
              onPress={() => handleExportPdf('all')}
            />
            <ActionPill
              label={pdfBusy === 'wa:all' ? 'Hazırlanıyor…' : 'Tümü WhatsApp'}
              icon="logo-whatsapp"
              tone="neutral"
              disabled={Boolean(pdfBusy) || (summary?.total_users ?? 0) === 0}
              onPress={() => handleExportPdf('all', undefined, true)}
            />
            {canSend ? (
              <ActionPill
                label="Tümüne Gönder"
                icon="paper-plane-outline"
                disabled={sending || (summary?.with_email ?? 0) === 0}
                onPress={openComposeAll}
              />
            ) : null}
            {canSend ? (
              <ActionPill
                label={allSelected ? 'Sayfa seçimini kaldır' : 'Sayfadakileri seç'}
                icon="checkmark-done-outline"
                tone="neutral"
                disabled={selectableContacts.length === 0}
                onPress={toggleSelectPage}
              />
            ) : null}
            {selectedCount === 1 ? (
              <>
                <ActionPill
                  label={pdfBusy?.startsWith('pdf:single') ? 'PDF…' : 'Seçili PDF'}
                  icon="document-text-outline"
                  tone="neutral"
                  disabled={Boolean(pdfBusy)}
                  onPress={() => handleExportPdf('single', Object.values(selected)[0])}
                />
                <ActionPill
                  label={pdfBusy?.startsWith('wa:single') ? 'Hazırlanıyor…' : 'WhatsApp'}
                  icon="logo-whatsapp"
                  tone="neutral"
                  disabled={Boolean(pdfBusy)}
                  onPress={() => handleExportPdf('single', Object.values(selected)[0], true)}
                />
              </>
            ) : null}
            {selectedCount > 0 ? (
              <>
                {canSend ? (
                  <ActionPill
                    label={`Toplu Mail (${selectedCount})`}
                    icon="mail-outline"
                    onPress={() => openCompose(Object.values(selected))}
                  />
                ) : null}
                <ActionPill label="Temizle" tone="neutral" onPress={() => setSelected({})} />
              </>
            ) : null}
          </View>
          {contactsQuery.loading && !contactsQuery.data ? <LoadingBlock label="Rehber yükleniyor…" /> : null}
          {contactsQuery.error ? <ErrorBlock message={contactsQuery.error} onRetry={contactsQuery.reload} /> : null}
        </>
      ) : (
        <>
          <ChipBar
            options={OUTBOX_FILTER_OPTIONS}
            value={outboxStatus}
            onChange={(value) => {
              setOutboxStatus(value as OutboxFilter);
              setOutboxOffset(0);
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
              {outboxQuery.data
                ? `Kuyrukta ${fmtNumber(outboxQuery.data.summary.queued)} · Zamanlandı ${fmtNumber(outboxQuery.data.summary.scheduled)} · Gönderildi ${fmtNumber(outboxQuery.data.summary.sent)} · Başarısız ${fmtNumber(outboxQuery.data.summary.failed)}`
                : 'Gönderim kayıtları'}
            </AppText>
            <ActionPill
              label={flushingQueue ? 'Gönderiliyor…' : 'Bekleyenleri Gönder'}
              icon="send-outline"
              disabled={flushingQueue || outboxQuery.loading}
              onPress={handleFlushOutbox}
            />
          </View>
          {outboxQuery.loading && !outboxQuery.data ? <LoadingBlock label="Gönderim geçmişi yükleniyor…" /> : null}
          {outboxQuery.error ? <ErrorBlock message={outboxQuery.error} onRetry={outboxQuery.reload} /> : null}
        </>
      )}
    </View>
  );

  function renderContact(contact: MailContact) {
    const name = contactName(contact);
    const expanded = expandedId === contact.id;
    const isSelected = Boolean(selected[contact.id]);
    const hasEmail = Boolean(contact.email && contact.email.trim());
    const acc = accountStatus(contact.status);
    const handle = contactHandle(contact);
    const plat = platformMeta(contact);

    return (
      <View style={[styles.card, isSelected ? styles.cardSelected : null]}>
        <View style={styles.cardTop}>
          {canSend ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected, disabled: !hasEmail }}
              disabled={!hasEmail}
              hitSlop={8}
              onPress={() => toggleSelect(contact)}
              style={[
                styles.checkbox,
                isSelected ? styles.checkboxOn : null,
                !hasEmail ? { opacity: 0.35 } : null,
              ]}
            >
              {isSelected ? <Ionicons name="checkmark" size={14} color={colors.onPrimary} /> : null}
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name} bilgilerini ${expanded ? 'gizle' : 'göster'}`}
            onPress={() => setExpandedId(expanded ? null : contact.id)}
            style={styles.cardMain}
          >
            <View>
              <Avatar
                uri={contact.avatar_url}
                name={name}
                userId={contact.id}
                size={46}
              />
              <View
                style={[
                  styles.onlineDot,
                  { backgroundColor: contact.online ? colors.success : colors.muted },
                ]}
              />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700', flexShrink: 1 }}>
                  {name}
                </AppText>
                {contact.username ? (
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    @{contact.username}
                  </AppText>
                ) : null}
                {contact.admin_role ? <Badge label={adminRole(contact.admin_role).label.toUpperCase()} tone="accent" /> : null}
                {contact.status && contact.status !== 'active' ? (
                  <Badge label={acc.label} tone={acc.tone} />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <AppText variant="small" color={colors.muted} style={{ width: 46 }}>
                  E-POSTA
                </AppText>
                <AppText
                  variant="caption"
                  color={contact.email ? colors.text : colors.muted}
                  numberOfLines={1}
                  style={{ flex: 1, fontStyle: contact.email ? 'normal' : 'italic' }}
                >
                  {contact.email || 'E-posta kayıtlı değil'}
                </AppText>
                {contact.email_confirmed_at ? (
                  <Ionicons name="checkmark-circle" size={13} color={colors.success} />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <AppText variant="small" color={colors.muted} style={{ width: 46 }}>
                  TELEFON
                </AppText>
                <AppText
                  variant="caption"
                  color={contact.phone ? colors.text : colors.muted}
                  numberOfLines={1}
                  style={{ flex: 1, fontStyle: contact.phone ? 'normal' : 'italic' }}
                >
                  {contact.phone || 'Telefon kayıtlı değil'}
                </AppText>
                {contact.phone_confirmed_at ? (
                  <Ionicons name="checkmark-circle" size={13} color={colors.success} />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <View style={[styles.platformPill, { backgroundColor: plat.bg }]}>
                  <AppText variant="small" color={plat.fg} style={{ fontWeight: '700' }}>
                    {plat.short}
                  </AppText>
                </View>
                <View style={[styles.todayPill, (contact.logins_today ?? 0) > 0 ? styles.todayPillOn : null]}>
                  <AppText
                    variant="small"
                    color={(contact.logins_today ?? 0) > 0 ? colors.accent : colors.muted}
                    style={{ fontWeight: '700' }}
                  >
                    Bugün {fmtNumber(contact.logins_today ?? 0)} giriş
                  </AppText>
                </View>
                <AppText variant="small" color={colors.textSecondary}>
                  Son giriş: {contact.last_login_at ? fmtRelative(contact.last_login_at) : 'Hiç giriş yapmadı'}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  •
                </AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  {fmtNumber(contact.login_count)} kez giriş
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  •
                </AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  Kayıt: {fmtDateTime(contact.created_at)}
                </AppText>
              </View>
            </View>
            <Ionicons
              name={expanded ? 'chevron-down' : 'chevron-forward'}
              size={18}
              color={colors.muted}
              style={{ marginTop: 12 }}
            />
          </Pressable>

          {canSend ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name} adlı kullanıcıya mail gönder`}
              accessibilityState={{ disabled: !hasEmail }}
              disabled={!hasEmail}
              hitSlop={6}
              onPress={() => openCompose([contact])}
              style={[styles.mailButton, !hasEmail ? { opacity: 0.35 } : null]}
            >
              <Ionicons name="mail-outline" size={18} color={colors.accent} />
            </Pressable>
          ) : null}
        </View>

        {expanded ? (
          <View style={styles.detail}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingVertical: spacing.xs }}>
              <ActionPill
                label={pdfBusy === `pdf:single:${contact.id}` ? 'PDF hazırlanıyor…' : 'PDF İndir'}
                icon="document-text-outline"
                tone="neutral"
                disabled={Boolean(pdfBusy)}
                onPress={() => handleExportPdf('single', contact)}
              />
              <ActionPill
                label={pdfBusy === `wa:single:${contact.id}` ? 'Hazırlanıyor…' : 'WhatsApp ile Gönder'}
                icon="logo-whatsapp"
                tone="neutral"
                disabled={Boolean(pdfBusy)}
                onPress={() => handleExportPdf('single', contact, true)}
              />
            </View>
            <KeyValueList
              rows={[
                { label: 'Kullanıcı ID', value: contact.id },
                { label: 'Kullanıcı adı', value: contact.username ? `@${contact.username}` : '—' },
                { label: 'Ad Soyad', value: handle || '—' },
                { label: 'E-posta', value: contact.email || 'Kayıtlı değil' },
                {
                  label: 'E-posta doğrulama',
                  value: contact.email_confirmed_at ? fmtDateTime(contact.email_confirmed_at) : 'Doğrulanmadı',
                },
                { label: 'Telefon', value: contact.phone || 'Kayıtlı değil' },
                {
                  label: 'Telefon doğrulama',
                  value: contact.phone_confirmed_at ? fmtDateTime(contact.phone_confirmed_at) : '—',
                },
                {
                  label: 'Durum',
                  value: <Badge label={acc.label} tone={acc.tone} />,
                },
                {
                  label: 'Ülke kodu',
                  value: contact.country_code ? contact.country_code.toUpperCase() : '—',
                },
                { label: 'Dil', value: contact.language ? contact.language.toUpperCase() : '—' },
                {
                  label: 'Son giriş',
                  value: contact.last_login_at
                    ? `${fmtDateTime(contact.last_login_at)} (${fmtRelative(contact.last_login_at)})`
                    : 'Hiç giriş yapmadı',
                },
                { label: 'Giriş sayısı', value: fmtNumber(contact.login_count) },
                { label: 'Bugünkü giriş', value: `${fmtNumber(contact.logins_today ?? 0)} kez` },
                { label: 'Platform', value: plat.label },
                {
                  label: 'İşletim sistemi',
                  value: [contact.os_name, contact.os_version].filter(Boolean).join(' ') || '—',
                },
                { label: 'Cihaz modeli', value: contact.device_model || '—' },
                { label: 'Uygulama sürümü', value: contact.app_version || '—' },
                { label: 'Tarayıcı', value: contact.browser || '—' },
                {
                  label: 'İstemci son görülme',
                  value: contact.client_last_seen_at
                    ? `${fmtDateTime(contact.client_last_seen_at)} (${fmtRelative(contact.client_last_seen_at)})`
                    : '—',
                },
                {
                  label: 'Son görülme',
                  value: contact.last_seen_at
                    ? `${fmtDateTime(contact.last_seen_at)} (${fmtRelative(contact.last_seen_at)})`
                    : '—',
                },
                { label: 'Çevrimiçi', value: contact.online ? 'Evet' : 'Hayır' },
                { label: 'Kayıt tarihi', value: fmtDateTime(contact.created_at) },
                {
                  label: 'Yönetici rolü',
                  value: contact.admin_role ? adminRole(contact.admin_role).label : '—',
                },
                { label: 'Kısa ID', value: shortId(contact.id) },
              ]}
            />
          </View>
        ) : null}
      </View>
    );
  }

  function renderHistoryRow(row: OutboxRow) {
    const meta = isFutureScheduledRow(row) ? SCHEDULED_META : (OUTBOX_META[row.status] ?? OUTBOX_META.queued);
    return (
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
              {row.recipient_name || row.recipient_email}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {row.recipient_email}
            </AppText>
          </View>
          <Badge label={meta.label} tone={meta.tone} />
        </View>
        <AppText variant="body" numberOfLines={2} style={{ fontWeight: '600' }}>
          {row.subject}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <AppText variant="small" color={colors.textSecondary}>
            Deneme: {row.attempts}
          </AppText>
          <AppText variant="small" color={colors.textSecondary}>
            Kuyruk: {fmtDateTime(row.created_at)}
          </AppText>
          {row.scheduled_at ? (
            <AppText variant="small" color={colors.textSecondary}>
              Planlanan: {fmtDateTime(row.scheduled_at)}
            </AppText>
          ) : null}
          {row.sent_at ? (
            <AppText variant="small" color={colors.textSecondary}>
              Gönderim: {fmtDateTime(row.sent_at)}
            </AppText>
          ) : null}
          {row.created_by_username ? (
            <AppText variant="small" color={colors.textSecondary}>
              Gönderen: @{row.created_by_username}
            </AppText>
          ) : null}
        </View>
        {row.error ? (
          <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: spacing.sm }}>
            <AppText variant="small" color={colors.danger}>
              Hata: {row.error}
            </AppText>
          </View>
        ) : null}
      </View>
    );
  }

  const footer = (
    <View style={{ paddingBottom: spacing.xxl }}>
      {tab === 'directory' && contactsQuery.data ? (
        <Pager
          total={contactsQuery.data.total}
          limit={contactsQuery.data.limit}
          offset={contactsQuery.data.offset}
          onChange={(next) => {
            setOffset(next);
            setExpandedId(null);
          }}
        />
      ) : null}
      {tab === 'history' && outboxQuery.data ? (
        <Pager
          total={outboxQuery.data.total}
          limit={outboxQuery.data.limit}
          offset={outboxQuery.data.offset}
          onChange={setOutboxOffset}
        />
      ) : null}
    </View>
  );

  return (
    <AdminPage>
      {tab === 'directory' ? (
        <FlatList<ListItem>
          data={listItems}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: spacing.lg }}
          ListHeaderComponent={<View style={{ marginBottom: spacing.sm }}>{header}</View>}
          renderItem={({ item }) =>
            item.type === 'group' ? (
              <View style={styles.groupHeader}>
                <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700', letterSpacing: 0.4 }}>
                  {item.label.toLocaleUpperCase('tr-TR')}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {item.count}
                </AppText>
              </View>
            ) : (
              renderContact(item.contact)
            )
          }
          ListEmptyComponent={
            !contactsQuery.loading && !contactsQuery.error && contactsQuery.data ? (
              <EmptyBlock
                title="Kişi bulunamadı"
                hint={search ? 'Arama kriterine uyan kullanıcı yok.' : 'Henüz kayıtlı kullanıcı yok.'}
              />
            ) : undefined
          }
          ListFooterComponent={footer}
        />
      ) : (
        <FlatList<OutboxRow>
          data={outboxQuery.data?.rows ?? []}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: spacing.lg }}
          ListHeaderComponent={<View style={{ marginBottom: spacing.sm }}>{header}</View>}
          renderItem={({ item }) => renderHistoryRow(item)}
          ListEmptyComponent={
            !outboxQuery.loading && !outboxQuery.error && outboxQuery.data ? (
              <EmptyBlock
                title="Gönderim kaydı yok"
                hint="Gönderilen veya kuyruğa alınan e-posta bulunmuyor."
              />
            ) : undefined
          }
          ListFooterComponent={footer}
        />
      )}

      <Sheet
        visible={composeOpen}
        title={
          composeAll
            ? 'Tümüne E-posta Gönder'
            : composeRecipients.length === 1
              ? 'E-posta Gönder'
              : `Toplu E-posta (${composeRecipients.length} kişi)`
        }
        subtitle={
          composeAll
            ? `${fmtNumber(summary?.with_email ?? 0)} kayıtlı e-posta adresine aynı konu ve mesaj gönderilir.`
            : composeRecipients.length === 1
              ? `${contactName(composeRecipients[0])} · ${composeRecipients[0]?.email ?? ''}`
              : 'Seçilen tüm kullanıcılara aynı konu ve mesaj gönderilir.'
        }
        onClose={() => {
          if (!sending) setComposeOpen(false);
        }}
        footer={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label="Vazgeç"
              variant="secondary"
              disabled={sending}
              onPress={() => setComposeOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              label={
                sendMode === 'scheduled'
                  ? composeAll
                    ? 'Tümünü Zamanla'
                    : composeRecipients.length === 1
                      ? 'Zamanla'
                      : `${composeRecipients.length} Kişiye Zamanla`
                  : composeAll
                    ? 'Tümüne Gönder'
                    : composeRecipients.length === 1
                      ? 'Gönder'
                      : `${composeRecipients.length} Kişiye Gönder`
              }
              loading={sending}
              onPress={handleSend}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {composeAll ? (
            <View style={styles.recipientsBox}>
              <AppText variant="caption" style={{ fontWeight: '700' }}>
                Tüm kullanıcılar ({fmtNumber(summary?.with_email ?? 0)} e-posta)
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                Geçerli e-posta adresi kayıtlı olan tüm kullanıcılara gönderilir; adresi olmayanlar atlanır.
              </AppText>
            </View>
          ) : null}
          {!composeAll && composeRecipients.length > 1 ? (
            <View style={styles.recipientsBox}>
              <AppText variant="caption" style={{ fontWeight: '700' }}>
                Alıcılar ({composeRecipients.length})
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {composeRecipients.slice(0, 24).map((contact) => (
                  <View key={contact.id} style={styles.recipientChip}>
                    <AppText variant="small" style={{ fontWeight: '600' }}>
                      {contactName(contact)}
                    </AppText>
                  </View>
                ))}
                {composeRecipients.length > 24 ? (
                  <View style={[styles.recipientChip, { backgroundColor: colors.accentSoft }]}>
                    <AppText variant="small" color={colors.accent} style={{ fontWeight: '600' }}>
                      +{composeRecipients.length - 24} kişi
                    </AppText>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Konu *
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {subject.trim().length} / {SUBJECT_MAX}
              </AppText>
            </View>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              maxLength={SUBJECT_MAX}
              placeholder="Örn. Sigo Chat'ten önemli bir duyuru"
              placeholderTextColor={colors.muted}
              editable={!sending}
              style={styles.input}
            />
          </View>

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Mesaj *
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {bodyText.trim().length} / {BODY_MAX}
              </AppText>
            </View>
            <TextInput
              value={bodyText}
              onChangeText={setBodyText}
              maxLength={BODY_MAX}
              multiline
              textAlignVertical="top"
              placeholder="E-posta içeriğini buraya yazın…"
              placeholderTextColor={colors.muted}
              editable={!sending}
              style={[styles.input, styles.textarea]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Gönderim zamanı *
            </AppText>
            <SegmentedControl
              options={[
                { value: 'now', label: 'Hemen Gönder' },
                { value: 'scheduled', label: 'Zamanlanmış Gönder' },
              ]}
              value={sendMode}
              onChange={(value) => {
                if (sending) return;
                setSendMode(value === 'scheduled' ? 'scheduled' : 'now');
                setFormError(null);
              }}
            />
          </View>

          {sendMode === 'scheduled' ? (
            <View style={styles.recipientsBox}>
              <AppText variant="caption" style={{ fontWeight: '700' }}>
                Zamanlanmış gönderim
              </AppText>
              <ChipBar
                options={SCHEDULE_PRESETS.map((preset) => ({ value: preset.key, label: preset.label }))}
                value={scheduleKey}
                onChange={(value) => {
                  if (sending) return;
                  setScheduleKey(value);
                  setFormError(null);
                }}
              />
              <AppText variant="small" color={colors.textSecondary}>
                Seçilen zaman: {fmtDateTime(schedulePreviewIso)} · E-posta bu saatte otomatik olarak gönderilir.
              </AppText>
            </View>
          ) : null}

          {sending && sendProgress ? <InfoBanner tone="info">{sendProgress}</InfoBanner> : null}
          {formError ? <InfoBanner tone="danger">{formError}</InfoBanner> : null}
          {sendResult && !formError ? (
            <InfoBanner tone={sendResult.failed > 0 ? 'warning' : 'info'}>
              {sendResult.scheduledAt
                ? `${sendResult.queued} e-posta ${fmtDateTime(sendResult.scheduledAt)} tarihinde otomatik gönderilmek üzere zamanlandı${sendResult.skipped > 0 ? `, ${sendResult.skipped} kişi atlandı` : ''}.`
                : `${sendResult.queued} kuyruğa alındı${sendResult.skipped > 0 ? `, ${sendResult.skipped} atlandı` : ''} · ${sendResult.sent} gönderildi${sendResult.failed > 0 ? `, ${sendResult.failed} başarısız` : ''}.`}
            </InfoBanner>
          ) : null}
        </View>
      </Sheet>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  cardSelected: {
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  cardMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  checkboxOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  onlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  mailButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  detail: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  platformPill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.sm,
  },
  todayPill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  todayPillOn: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentSoft,
  },
  recipientsBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  recipientChip: {
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.text,
  },
  textarea: {
    minHeight: 180,
    lineHeight: 21,
  },
});
