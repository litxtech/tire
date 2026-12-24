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

export interface SupportMessage {
  id: string;
  authorRole: 'user' | 'admin';
  body: string;
  createdAt: string;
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
    messages?: { id: string; author_role: 'user' | 'admin'; body: string; created_at: string }[];
  };
  if (!payload.ticket) throw toDataError(new Error('ticket_not_found'), 'errors.loadFailed');
  return {
    ticket: parseTicket(payload.ticket),
    messages: (payload.messages ?? []).map((message) => ({
      id: message.id,
      authorRole: message.author_role,
      body: message.body,
      createdAt: message.created_at,
    })),
  };
}

export async function createTicket(
  category: SupportCategory,
  subject: string,
  body: string
): Promise<SupportTicket> {
  const { data, error } = await supabase.rpc('create_support_ticket', {
    p_category: category,
    p_subject: subject,
    p_body: body,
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
