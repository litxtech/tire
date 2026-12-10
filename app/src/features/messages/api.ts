import { parseLocationMetadata } from '@/features/maps/api';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import type {
  ChatMessage,
  ChatPeer,
  ConversationSummary,
  MessageAttachment,
  MessageKind,
  MessageReceipt,
  MessageReaction,
  MessageStatus,
  OutgoingAttachment,
  QueuedMessage,
} from './types';

interface RawPeer {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
}

interface RawMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  client_id: string;
  body: string | null;
  kind: MessageKind;
  reply_to_id: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_for_all: boolean;
  created_at: string;
  sender: RawPeer;
  attachments: {
    id: string;
    kind: MessageAttachment['kind'];
    url: string;
    file_name: string | null;
    content_type: string | null;
    size_bytes: number | null;
    duration_ms: number | null;
    width: number | null;
    height: number | null;
    metadata?: unknown;
  }[];
  reactions: { user_id: string; emoji: string }[];
  receipts: { user_id: string; delivered_at: string | null; read_at: string | null }[];
  translations: Record<string, string>;
}

interface RawConversation {
  id: string;
  peer: RawPeer;
  online: boolean;
  last_seen_at: string | null;
  unread_count: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  last_read_at: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: MessageKind | null;
}

function parsePeer(raw: RawPeer): ChatPeer {
  return {
    id: raw.id,
    username: raw.username,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url,
    countryCode: raw.country_code,
  };
}

function parseReceipt(raw: { user_id: string; delivered_at: string | null; read_at: string | null }): MessageReceipt {
  return { userId: raw.user_id, deliveredAt: raw.delivered_at, readAt: raw.read_at };
}

function parseReaction(raw: { user_id: string; emoji: string }): MessageReaction {
  return { userId: raw.user_id, emoji: raw.emoji };
}

function parseAttachment(raw: RawMessage['attachments'][number]): MessageAttachment {
  return {
    id: raw.id,
    kind: raw.kind,
    url: raw.url,
    fileName: raw.file_name,
    contentType: raw.content_type,
    sizeBytes: raw.size_bytes,
    durationMs: raw.duration_ms,
    width: raw.width,
    height: raw.height,
    metadata: parseLocationMetadata(raw.metadata),
  };
}

/** Sunucu kaydından görüntüleyenin gördüğü durum: karşı tarafın makbuzu esas alınır. */
export function resolveStatus(message: ChatMessage, viewerId: string | null): MessageStatus {
  if (message.status === 'sending' || message.status === 'queued' || message.status === 'failed') {
    return message.status;
  }
  if (!viewerId || message.senderId !== viewerId) return 'sent';
  const peerReceipt = message.receipts.find((receipt) => receipt.userId !== viewerId);
  if (peerReceipt?.readAt) return 'read';
  if (peerReceipt?.deliveredAt) return 'delivered';
  return 'sent';
}

export function parseMessage(raw: RawMessage, viewerId?: string | null): ChatMessage {
  const message: ChatMessage = {
    id: raw.id,
    conversationId: raw.conversation_id,
    senderId: raw.sender_id,
    clientId: raw.client_id,
    body: raw.body,
    kind: raw.kind,
    replyToId: raw.reply_to_id,
    editedAt: raw.edited_at,
    deletedAt: raw.deleted_at,
    deletedForAll: raw.deleted_for_all,
    createdAt: raw.created_at,
    sender: parsePeer(raw.sender),
    attachments: (raw.attachments ?? []).map(parseAttachment),
    reactions: (raw.reactions ?? []).map(parseReaction),
    receipts: (raw.receipts ?? []).map(parseReceipt),
    translations: raw.translations ?? {},
    status: 'sent',
  };
  message.status = resolveStatus(message, viewerId ?? null);
  return message;
}

function parseConversation(raw: RawConversation): ConversationSummary {
  return {
    id: raw.id,
    peer: parsePeer(raw.peer),
    online: Boolean(raw.online),
    lastSeenAt: raw.last_seen_at,
    unreadCount: Number(raw.unread_count ?? 0),
    pinned: Boolean(raw.pinned),
    archived: Boolean(raw.archived),
    muted: Boolean(raw.muted),
    lastReadAt: raw.last_read_at,
    lastMessageAt: raw.last_message_at,
    lastMessagePreview: raw.last_message_preview,
    lastMessageKind: raw.last_message_kind,
  };
}

function errorKeyFor(message: string): TranslationKey | null {
  if (message.includes('blocked')) return 'messages.blocked';
  if (message.includes('rate_limited')) return 'messages.rateLimited';
  if (message.includes('peer_unavailable')) return 'messages.peerUnavailable';
  if (message.includes('empty_message')) return 'messages.emptyMessage';
  if (message.includes('invalid_reply')) return 'messages.sendFailed';
  return null;
}

function toMessageError(error: unknown, fallback: TranslationKey) {
  const message = (error as { message?: string } | null)?.message ?? '';
  const key = errorKeyFor(message);
  return toDataError(error, key ?? fallback);
}

export async function startDirectConversation(peerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_direct_conversation', { p_peer: peerId });
  if (error) throw toMessageError(error, 'messages.startFailed');
  const id = (data as { conversation_id?: string } | null)?.conversation_id;
  if (!id) throw toMessageError(new Error('missing conversation'), 'messages.startFailed');
  return id;
}

export async function listConversations(conversationId?: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc('list_conversations', {
    p_conversation_id: conversationId ?? null,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as RawConversation[]).map(parseConversation);
}

export async function fetchConversation(conversationId: string): Promise<ConversationSummary | null> {
  const rows = await listConversations(conversationId);
  return rows[0] ?? null;
}

export async function fetchMessages(
  conversationId: string,
  before: string | null,
  limit = 30
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const { data, error } = await supabase.rpc('get_messages', {
    p_conversation_id: conversationId,
    p_before: before,
    p_limit: limit,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const payload = data as { messages?: RawMessage[]; has_more?: boolean } | null;
  return {
    messages: (payload?.messages ?? []).map((row) => parseMessage(row)),
    hasMore: Boolean(payload?.has_more),
  };
}

export async function fetchMessage(messageId: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('get_message', { p_message_id: messageId });
  if (error) throw toMessageError(error, 'errors.loadFailed');
  return parseMessage(data as RawMessage);
}

export async function sendMessage(item: QueuedMessage): Promise<ChatMessage> {
  const attachment = item.attachment
    ? {
        ...item.attachment,
        ...(item.attachment.metadata
          ? {
              latitude: item.attachment.metadata.latitude,
              longitude: item.attachment.metadata.longitude,
              label: item.attachment.metadata.label,
            }
          : {}),
      }
    : null;
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation_id: item.conversationId,
    p_client_id: item.clientId,
    p_body: item.body,
    p_kind: item.kind,
    p_reply_to: item.replyToId,
    p_attachment: attachment,
  });
  if (error) throw toMessageError(error, 'messages.sendFailed');
  return parseMessage(data as RawMessage);
}

export async function markMessagesDelivered(conversationId: string, upTo?: string): Promise<void> {
  const args: Record<string, unknown> = { p_conversation_id: conversationId };
  if (upTo) args.p_up_to = upTo;
  const { error } = await supabase.rpc('mark_messages_delivered', args);
  if (error) throw toDataError(error, 'errors.unknown');
}

export async function markMessagesRead(conversationId: string, upTo?: string): Promise<void> {
  const args: Record<string, unknown> = { p_conversation_id: conversationId };
  if (upTo) args.p_up_to = upTo;
  const { error } = await supabase.rpc('mark_messages_read', args);
  if (error) throw toDataError(error, 'errors.unknown');
}

export async function editMessage(messageId: string, body: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('edit_message', {
    p_message_id: messageId,
    p_body: body,
  });
  if (error) throw toMessageError(error, 'messages.editFailed');
  return parseMessage(data as RawMessage);
}

export async function deleteMessage(messageId: string, forAll: boolean): Promise<void> {
  const { error } = await supabase.rpc('delete_message', {
    p_message_id: messageId,
    p_for_all: forAll,
  });
  if (error) throw toMessageError(error, 'messages.deleteFailed');
}

export async function toggleReaction(messageId: string, emoji: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('toggle_message_reaction', {
    p_message_id: messageId,
    p_emoji: emoji,
  });
  if (error) throw toDataError(error, 'errors.unknown');
  return Boolean((data as { active?: boolean } | null)?.active);
}

export async function setConversationFlags(
  conversationId: string,
  flags: { pinned?: boolean; archived?: boolean; muted?: boolean }
): Promise<void> {
  const { error } = await supabase.rpc('set_conversation_flags', {
    p_conversation_id: conversationId,
    p_pinned: flags.pinned ?? null,
    p_archived: flags.archived ?? null,
    p_muted: flags.muted ?? null,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function markConversationUnread(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_unread', {
    p_conversation_id: conversationId,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function searchMessages(
  query: string,
  conversationId?: string
): Promise<{ conversationId: string; message: ChatMessage }[]> {
  const { data, error } = await supabase.rpc('search_messages', {
    p_query: query,
    p_conversation_id: conversationId ?? null,
    p_limit: 30,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as { conversation_id: string; message: RawMessage }[]).map((row) => ({
    conversationId: row.conversation_id,
    message: parseMessage(row.message),
  }));
}

export async function putTranslation(messageId: string, language: string, body: string): Promise<void> {
  const { error } = await supabase.rpc('put_message_translation', {
    p_message_id: messageId,
    p_language: language,
    p_body: body,
  });
  if (error) throw toDataError(error, 'messages.translateFailed');
}

export async function translateText(text: string, target: string): Promise<string> {
  try {
    const data = await mediaApiFetch<{ translation?: string }>('/messages/translate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, target }),
    });
    if (!data.translation) throw new DataError('messages.translateFailed');
    return data.translation;
  } catch (error) {
    if (error instanceof Error && error.message.includes('translation_quota_exceeded')) {
      throw new DataError('messages.translationLimit');
    }
    throw toDataError(error, 'messages.translateFailed');
  }
}

export type { OutgoingAttachment };
