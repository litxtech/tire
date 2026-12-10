import type { TranslationKey } from '@/i18n';
import type { LocationMetadata } from '@/features/maps/types';

export type MessageKind = 'text' | 'image' | 'video' | 'audio' | 'file' | 'location' | 'system';

export type MessageStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ChatPeer {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
}

export interface MessageAttachment {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'file' | 'location';
  url: string;
  fileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  metadata: LocationMetadata | null;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface MessageReceipt {
  userId: string;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string;
  body: string | null;
  kind: MessageKind;
  replyToId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  deletedForAll: boolean;
  createdAt: string;
  sender: ChatPeer;
  attachments: MessageAttachment[];
  reactions: MessageReaction[];
  receipts: MessageReceipt[];
  translations: Record<string, string>;
  /** Yalnızca yerel iyimser mesajlarda dolu. */
  status: MessageStatus;
  errorKey?: TranslationKey;
}

export interface ConversationSummary {
  id: string;
  peer: ChatPeer;
  online: boolean;
  lastSeenAt: string | null;
  unreadCount: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  lastReadAt: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageKind: MessageKind | null;
}

export interface OutgoingAttachment {
  kind: 'image' | 'video' | 'audio' | 'file' | 'location';
  url: string;
  storageKey?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  durationMs?: number;
  width?: number;
  height?: number;
  metadata?: LocationMetadata | null;
}

export interface QueuedMessage {
  conversationId: string;
  clientId: string;
  body: string | null;
  kind: MessageKind;
  replyToId: string | null;
  attachment?: OutgoingAttachment;
  createdAt: string;
  attempts: number;
}
