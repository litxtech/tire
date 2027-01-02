import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

export type SupportCategory =
  | 'account'
  | 'payment'
  | 'withdrawal'
  | 'kyc'
  | 'technical'
  | 'abuse'
  | 'other';

export type SupportStatus = 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';

interface RawTicket {
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  message_count?: number;
}

export interface SupportTicket {
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  lastMessageAt: string;
  createdAt: string;
  closedAt: string | null;
  messageCount: number;
}

function parseTicket(raw: RawTicket): SupportTicket {
  return {
    id: raw.id,
    category: raw.category,
    subject: raw.subject,
    status: raw.status,
    lastMessageAt: raw.last_message_at,
    createdAt: raw.created_at,
    closedAt: raw.closed_at,
    messageCount: Number(raw.message_count ?? 0),
  };
}

export interface SupportAttachment {
  kind: 'image' | 'video';
  url: string;
  fileName: string | null;
  width: number | null;
  height: number | null;
}

export interface SupportMessage {
  id: string;
  authorRole: 'user' | 'admin';
  /** Silinmiş mesajlarda boş metin döner; `deletedForAll` ile ayırt edilir. */
  body: string;
  createdAt: string;
  attachments: SupportAttachment[];
  deletedForAll: boolean;
}

interface RawSupportAttachment {
  kind?: string | null;
  url?: string | null;
  file_name?: string | null;
  fileName?: string | null;
  width?: number | null;
  height?: number | null;
}

interface RawSupportMessage {
  id: string;
  author_role: 'user' | 'admin';
  body: string | null;
  created_at: string;
  attachments?: RawSupportAttachment[] | null;
  deleted_at?: string | null;
  deleted_for_all?: boolean | null;
}

function parseAttachments(raw: RawSupportAttachment[] | null | undefined): SupportAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: SupportAttachment[] = [];
  for (const item of raw) {
    const url = typeof item?.url === 'string' ? item.url.trim() : '';
    if (!url) continue;
    out.push({
      kind: item.kind === 'video' ? 'video' : 'image',
      url,
      fileName: item.file_name ?? item.fileName ?? null,
      width: typeof item.width === 'number' ? item.width : null,
      height: typeof item.height === 'number' ? item.height : null,
    });
  }
  return out;
}

export async function listMyTickets(): Promise<SupportTicket[]> {
  const { data, error } = await supabase.rpc('list_my_support_tickets');
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as RawTicket[]).map(parseTicket);
}

export async function getMyTicket(
  ticketId: string
): Promise<{ ticket: SupportTicket; messages: SupportMessage[] }> {
  const { data, error } = await supabase.rpc('get_my_support_ticket', { p_ticket_id: ticketId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const payload = (data ?? {}) as {
    ticket?: RawTicket;
    messages?: RawSupportMessage[];
  };
  if (!payload.ticket) throw toDataError(new Error('ticket_not_found'), 'errors.loadFailed');
  return {
    ticket: parseTicket(payload.ticket),
    messages: (payload.messages ?? []).map((message) => {
      const deleted = Boolean(message.deleted_for_all || message.deleted_at);
      return {
        id: message.id,
        authorRole: message.author_role,
        body: deleted ? '' : (message.body ?? ''),
        createdAt: message.created_at,
        attachments: deleted ? [] : parseAttachments(message.attachments),
        deletedForAll: deleted,
      };
    }),
  };
}

export async function createTicket(
  category: SupportCategory,
  subject: string,
  body: string,
  attachments: SupportAttachment[] = []
): Promise<SupportTicket> {
  const { data, error } = await supabase.rpc('create_support_ticket', {
    p_category: category,
    p_subject: subject,
    p_body: body,
    p_attachments: attachments.map((item) => ({
      kind: item.kind,
      url: item.url,
      file_name: item.fileName,
      width: item.width,
      height: item.height,
    })),
  });
  if (error) throw toDataError(error, 'help.createFailed');
  return parseTicket(data as RawTicket);
}

export async function replyToTicket(ticketId: string, body: string): Promise<void> {
  const { error } = await supabase.rpc('reply_to_my_support_ticket', {
    p_ticket_id: ticketId,
    p_body: body,
  });
  if (error) throw toDataError(error, 'help.replyFailed');
}

export async function closeTicket(ticketId: string): Promise<void> {
  const { error } = await supabase.rpc('close_my_support_ticket', { p_ticket_id: ticketId });
  if (error) throw toDataError(error, 'help.closeFailed');
}

/**
 * Talepteki balonların, görüntüleyenin dilinde daha önce çevrilmiş metinleri.
 * {"<message_id>": "<çeviri>"} — yoksa boş nesne döner.
 */
export async function getTicketTranslations(
  ticketId: string,
  language: string
): Promise<Record<string, string>> {
  const { data, error } = await supabase.rpc('get_ticket_thread_translations', {
    p_ticket_id: ticketId,
    p_language: language,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return (data ?? {}) as Record<string, string>;
}

export async function putTicketTranslation(
  messageId: string,
  language: string,
  body: string
): Promise<void> {
  const { error } = await supabase.rpc('put_ticket_message_translation', {
    p_message_id: messageId,
    p_language: language,
    p_body: body,
  });
  if (error) throw toDataError(error, 'messages.translateFailed');
}
